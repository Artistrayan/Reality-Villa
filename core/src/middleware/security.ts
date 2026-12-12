import type { NextFunction, Request, Response } from 'express';
import { StandardErrorCode } from '../../../shared/types/core.ts';
import { buildErrorEnvelope } from '../errors/platform-error.ts';

export type RateLimiterMode = 'in-memory-single-instance' | 'redis-distributed';

export interface IRateLimitStore {
  readonly mode: RateLimiterMode;
  increment(key: string, windowMs: number): Promise<BucketRecord> | BucketRecord;
}

export interface RateLimitOptions {
  windowMs: number;
  maxRequests: number;
  keyPrefix?: string;
  store?: IRateLimitStore;
}

export interface BucketRecord {
  count: number;
  resetAtMs: number;
}

/**
 * Single-instance in-memory rate limit store.
 * Valid ONLY for single-replica deployments; swap with a Redis-backed
 * IRateLimitStore (atomic INCR + PEXPIRE) before horizontal scaling.
 */
export class InMemoryRateLimitStore implements IRateLimitStore {
  readonly mode: RateLimiterMode = 'in-memory-single-instance';
  private readonly buckets = new Map<string, BucketRecord>();

  increment(key: string, windowMs: number): BucketRecord {
    const now = Date.now();
    if (this.buckets.size > 5000) {
      for (const [k, v] of this.buckets.entries()) {
        if (v.resetAtMs <= now) this.buckets.delete(k);
      }
    }
    let bucket = this.buckets.get(key);
    if (!bucket || bucket.resetAtMs <= now) {
      bucket = { count: 0, resetAtMs: now + windowMs };
      this.buckets.set(key, bucket);
    }
    bucket.count += 1;
    return { ...bucket };
  }
}

export function createRateLimiter(options: RateLimitOptions) {
  const store = options.store ?? new InMemoryRateLimitStore();
  const windowMs = Math.max(1000, options.windowMs);
  const maxRequests = Math.max(1, options.maxRequests);
  const keyPrefix = options.keyPrefix || 'core';

  const middleware = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const now = Date.now();
      const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
      const key = `${keyPrefix}:${clientIp}`;

      const bucket = await store.increment(key, windowMs);
      const remaining = Math.max(0, maxRequests - bucket.count);
      const resetSeconds = Math.ceil(Math.max(0, bucket.resetAtMs - now) / 1000);

      res.setHeader('X-RateLimit-Limit', String(maxRequests));
      res.setHeader('X-RateLimit-Remaining', String(remaining));
      res.setHeader('X-RateLimit-Reset', String(resetSeconds));

      if (bucket.count > maxRequests) {
        const correlationId = String(res.locals['correlationId'] || 'corr_rate_limited');
        res.setHeader('Retry-After', String(Math.max(1, resetSeconds)));
        res
          .status(429)
          .json(
            buildErrorEnvelope(
              StandardErrorCode.BAD_REQUEST,
              'Rate limit exceeded. Please retry after the cooldown window.',
              correlationId,
              { retryAfterSeconds: Math.max(1, resetSeconds), limiterMode: store.mode },
            ),
          );
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };

  return Object.assign(middleware, { mode: store.mode });
}

export function getAllowedOrigins(): Set<string> {
  const origins = new Set<string>();
  const addOrigin = (raw: string | undefined) => {
    if (!raw) return;
    const trimmed = raw.trim();
    if (!trimmed || trimmed === '*') return;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        origins.add(parsed.origin);
      }
    } catch {
      // Ignore invalid origin entries
    }
  };

  const rawList = process.env['CORS_ALLOWED_ORIGINS'] || '';
  for (const part of rawList.split(',')) {
    addOrigin(part);
  }
  addOrigin(process.env['GITHUB_PAGES_ORIGIN']);
  addOrigin(process.env['APP_URL']);
  return origins;
}

export function createCorsMiddleware(allowedOriginsProvider: () => Set<string> = getAllowedOrigins) {
  return (req: Request, res: Response, next: NextFunction): void => {
    res.setHeader('Vary', 'Origin');

    const origin = req.headers.origin;
    // Native Android and server clients do not send a browser Origin header;
    // do not misclassify them as cross-origin browser traffic.
    if (origin === undefined) {
      next();
      return;
    }

    const hostHeader = req.get('x-forwarded-host') || req.get('host');
    const protoHeader = req.get('x-forwarded-proto') || req.protocol;
    const sameOrigin = hostHeader ? `${protoHeader}://${hostHeader}` : '';

    const allowed = allowedOriginsProvider();
    const isPermitted = origin.length > 0 && (origin === sameOrigin || allowed.has(origin));

    if (!isPermitted) {
      if (req.method === 'OPTIONS') {
        res.status(403).end();
        return;
      }
      const correlationId = String(res.locals['correlationId'] || 'corr_cors_denied');
      res
        .status(403)
        .json(
          buildErrorEnvelope(
            StandardErrorCode.FORBIDDEN,
            'Cross-origin request denied by Core CORS policy.',
            correlationId,
          ),
        );
      return;
    }

    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Authorization, Content-Type, X-Correlation-Id, X-Client-Platform',
    );
    res.setHeader(
      'Access-Control-Expose-Headers',
      'X-Correlation-Id, X-API-Version, X-RateLimit-Limit, X-RateLimit-Remaining',
    );

    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }

    next();
  };
}

export function securityHeadersMiddleware(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cache-Control', 'no-store');
  next();
}
