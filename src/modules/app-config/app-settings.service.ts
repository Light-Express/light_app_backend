import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { CacheService } from '../../common/cache/cache.service';
import {
  type AppConfig,
  type AppSettingKey,
  type AppSettings,
  DEFAULT_APP_SETTINGS,
} from './app-config.types';
import { AppSetting } from './entities/app-setting.entity';

export const SETTINGS_CACHE_KEY = 'app-settings';
export const SETTINGS_CACHE_TTL_SECONDS = 60;

/**
 * Read-only access to `app_settings`, cached in Redis for 60 s and shared by every instance.
 * Exported for other modules (orders reads `serviceArea` and `operatingHours`).
 */
@Injectable()
export class AppSettingsService {
  private loading: Promise<AppSettings> | null = null;

  constructor(
    @InjectRepository(AppSetting)
    private readonly settings: Repository<AppSetting>,
    private readonly cache: CacheService,
  ) {}

  async get<K extends AppSettingKey>(key: K): Promise<AppSettings[K]> {
    return (await this.all())[key];
  }

  /**
   * GET /app/config. A disabled or missing banner is left out, as the app expects. Dispatch
   * settings are server-only and never listed here.
   */
  async appConfig(): Promise<AppConfig> {
    const settings = await this.all();
    const config: AppConfig = {
      minAppVersion: settings.minAppVersion,
      storeUrl: settings.storeUrl,
      featureFlags: settings.featureFlags,
      serviceArea: settings.serviceArea,
      operatingHours: settings.operatingHours,
      support: settings.support,
    };
    if (settings.featureFlags.promoBanner && settings.promoBanner) {
      config.promoBanner = settings.promoBanner;
    }
    return config;
  }

  /** Forget the cached settings on every instance, e.g. after an admin edit. */
  invalidate(): Promise<void> {
    return this.cache.delete(SETTINGS_CACHE_KEY);
  }

  private all(): Promise<AppSettings> {
    // Concurrent requests in this process share one cache lookup (and one query on a miss).
    this.loading ??= this.cachedOrLoad().finally(() => {
      this.loading = null;
    });
    return this.loading;
  }

  private async cachedOrLoad(): Promise<AppSettings> {
    const cached = await this.cache.get<AppSettings>(SETTINGS_CACHE_KEY);
    if (cached) return cached;
    const settings = await this.load();
    await this.cache.set(
      SETTINGS_CACHE_KEY,
      settings,
      SETTINGS_CACHE_TTL_SECONDS,
    );
    return settings;
  }

  private async load(): Promise<AppSettings> {
    const rows = await this.settings.find();
    const stored = Object.fromEntries(rows.map((row) => [row.key, row.value]));
    const settings = { ...DEFAULT_APP_SETTINGS };
    for (const key of Object.keys(DEFAULT_APP_SETTINGS) as AppSettingKey[]) {
      if (key in stored) {
        (settings as Record<AppSettingKey, unknown>)[key] = stored[key];
      }
    }
    return settings;
  }
}
