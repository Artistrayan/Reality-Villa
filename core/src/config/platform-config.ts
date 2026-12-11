import type { VerifiedActor } from '../../../contracts/v1/core-api.ts';
import {
  CORE_API_VERSION,
  PlatformSettingsUpdateInputSchema,
  StandardErrorCode,
  type PlatformSettings,
  type PlatformSettingsUpdateInput,
} from '../../../shared/types/core.ts';
import { PlatformError } from '../errors/platform-error.ts';
import type { FirestoreRestClient } from '../storage/firestore-rest.ts';

export interface PublicBrandConfig {
  brandName: string;
  brandSlug: string;
  environment: 'development' | 'staging' | 'production';
  apiVersion: string;
}

const DEFAULT_MODULES = ['core'];

export class PlatformConfigService {
  private readonly store: FirestoreRestClient;
  private cachedBrand: PublicBrandConfig;

  constructor(store: FirestoreRestClient) {
    this.store = store;
    this.cachedBrand = this.loadEnvDefaults();
  }

  loadEnvDefaults(): PublicBrandConfig {
    const rawEnv = process.env['PLATFORM_ENVIRONMENT'];
    const environment: PublicBrandConfig['environment'] =
      rawEnv === 'production' || rawEnv === 'staging' ? rawEnv : 'development';

    const brandName = (process.env['PLATFORM_BRAND_NAME'] || 'Reality Villa').trim().slice(0, 80);
    const brandSlug = (process.env['PLATFORM_BRAND_SLUG'] || 'reality-villa')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'platform';

    return {
      brandName,
      brandSlug,
      environment,
      apiVersion: CORE_API_VERSION,
    };
  }

  getPublicBrandConfig(): PublicBrandConfig {
    return { ...this.cachedBrand };
  }

  async getSettings(actor: VerifiedActor, idToken: string): Promise<PlatformSettings> {
    const existing = await this.store.getDocument<PlatformSettings>(
      'platform_settings',
      'global',
      idToken,
    );

    if (existing) {
      this.cachedBrand = {
        brandName: existing.brandName,
        brandSlug: existing.brandSlug,
        environment: existing.environment,
        apiVersion: existing.apiVersion,
      };
      return existing;
    }

    const defaults = this.loadEnvDefaults();
    const initial: PlatformSettings = {
      settingId: 'global',
      brandName: defaults.brandName,
      brandSlug: defaults.brandSlug,
      environment: defaults.environment,
      apiVersion: defaults.apiVersion,
      maintenanceMode: false,
      defaultLocale: 'fa',
      allowedModuleIds: DEFAULT_MODULES,
      updatedBy: actor.uid,
    };

    try {
      return await this.store.createDocumentWithServerTimestamps<PlatformSettings>(
        'platform_settings',
        'global',
        initial,
        ['createdAt', 'updatedAt'],
        idToken,
      );
    } catch (error) {
      if (error instanceof PlatformError && error.code === StandardErrorCode.FORBIDDEN) {
        // Non-admin verified user reading before first admin bootstrap returns env defaults cleanly
        return initial;
      }
      throw error;
    }
  }

  async updateSettings(
    actor: VerifiedActor,
    rawInput: unknown,
    idToken: string,
  ): Promise<PlatformSettings> {
    const parsed = PlatformSettingsUpdateInputSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new PlatformError(
        StandardErrorCode.VALIDATION_FAILED,
        400,
        'Invalid platform configuration payload.',
        { issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) },
      );
    }

    const input: PlatformSettingsUpdateInput = parsed.data;
    const existing = await this.store.getDocument<PlatformSettings>(
      'platform_settings',
      'global',
      idToken,
    );

    if (!existing) {
      const defaults = this.loadEnvDefaults();
      const created = await this.store.createDocumentWithServerTimestamps<PlatformSettings>(
        'platform_settings',
        'global',
        {
          settingId: 'global',
          brandName: input.brandName,
          brandSlug: input.brandSlug,
          environment: defaults.environment,
          apiVersion: defaults.apiVersion,
          maintenanceMode: input.maintenanceMode,
          defaultLocale: input.defaultLocale,
          allowedModuleIds: input.allowedModuleIds,
          updatedBy: actor.uid,
        },
        ['createdAt', 'updatedAt'],
        idToken,
      );
      this.cachedBrand = {
        brandName: created.brandName,
        brandSlug: created.brandSlug,
        environment: created.environment,
        apiVersion: created.apiVersion,
      };
      return created;
    }

    const updated = await this.store.updateDocumentWithServerTimestamp<PlatformSettings>(
      'platform_settings',
      'global',
      {
        brandName: input.brandName,
        brandSlug: input.brandSlug,
        maintenanceMode: input.maintenanceMode,
        defaultLocale: input.defaultLocale,
        allowedModuleIds: input.allowedModuleIds,
        updatedBy: actor.uid,
      },
      ['updatedAt'],
      idToken,
    );

    this.cachedBrand = {
      brandName: updated.brandName,
      brandSlug: updated.brandSlug,
      environment: updated.environment,
      apiVersion: updated.apiVersion,
    };

    return updated;
  }
}
