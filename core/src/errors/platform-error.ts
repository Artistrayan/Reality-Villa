import type { NextFunction, Request, Response } from 'express';
import {
  CORE_API_VERSION,
  StandardErrorCode,
  type ApiEnvelope,
} from '../../../shared/types/core.ts';

export class PlatformError extends Error {
  readonly code: StandardErrorCode;
  readonly httpStatus: number;
  readonly details?: Record<string, unknown>;

  constructor(
    code: StandardErrorCode,
    httpStatus: number,
    message: string,
    details?: Record<string, unknown>,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'PlatformError';
    this.code = code;
    this.httpStatus = httpStatus;
    this.details = details;
  }
}

export function buildSuccessEnvelope<T>(data: T, correlationId: string): ApiEnvelope<T> {
  return {
    ok: true,
    apiVersion: CORE_API_VERSION,
    correlationId,
    timestamp: new Date().toISOString(),
    data,
  };
}

export function buildErrorEnvelope(
  code: StandardErrorCode,
  message: string,
  correlationId: string,
  details?: Record<string, unknown>,
): ApiEnvelope<never> {
  return {
    ok: false,
    apiVersion: CORE_API_VERSION,
    correlationId,
    timestamp: new Date().toISOString(),
    error: {
      code,
      message,
      ...(details ? { details } : {}),
    },
  };
}

export function sendSuccess<T>(res: Response, status: number, data: T, correlationId: string): void {
  res.status(status).json(buildSuccessEnvelope(data, correlationId));
}

export function coreErrorMiddleware(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const correlationId = (res.locals['correlationId'] as string | undefined) || 'corr_unknown';

  if (err instanceof PlatformError) {
    res
      .status(err.httpStatus)
      .json(buildErrorEnvelope(err.code, err.message, correlationId, err.details));
    return;
  }

  // Handle Express JSON body-parser malformed JSON and oversized payload errors cleanly
  if (
    err instanceof SyntaxError &&
    typeof (err as { status?: number }).status === 'number' &&
    (err as { status?: number }).status === 400
  ) {
    res
      .status(400)
      .json(
        buildErrorEnvelope(
          StandardErrorCode.BAD_REQUEST,
          'Malformed JSON request body.',
          correlationId,
        ),
      );
    return;
  }

  if (
    typeof err === 'object' &&
    err !== null &&
    ((err as { type?: string }).type === 'entity.too.large' ||
      (err as { status?: number }).status === 413)
  ) {
    res
      .status(413)
      .json(
        buildErrorEnvelope(
          StandardErrorCode.BAD_REQUEST,
          'Request payload exceeds allowed size limit.',
          correlationId,
        ),
      );
    return;
  }

  console.error(
    JSON.stringify({
      level: 'error',
      module: 'core',
      correlationId,
      path: req.originalUrl,
      method: req.method,
      error: err instanceof Error ? err.message : String(err),
    }),
  );

  res
    .status(500)
    .json(
      buildErrorEnvelope(
        StandardErrorCode.INTERNAL_ERROR,
        'An unexpected internal platform error occurred.',
        correlationId,
      ),
    );
}
