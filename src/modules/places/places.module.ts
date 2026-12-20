import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env';
import { AppConfigModule } from '../app-config/app-config.module';
import { DistanceService } from './distance/distance.port';
import { StraightLineDistanceService } from './distance/straight-line.adapter';
import { GeocodingProvider } from './geocoding/geocoding.port';
import { MapTilerGeocoder } from './geocoding/maptiler.adapter';
import { StaticGeocoder } from './geocoding/static.adapter';
import { PlacesController } from './places.controller';
import { PlacesRateLimitGuard } from './places.rate-limit';
import { PlacesService } from './places.service';

/**
 * Owns /places/autocomplete and /places/reverse (proxies MapTiler, Uyo only) and exports
 * `DistanceService` for orders.
 */
@Module({
  imports: [AppConfigModule],
  controllers: [PlacesController],
  providers: [
    {
      provide: GeocodingProvider,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const key = config.get('MAPTILER_API_KEY', { infer: true });
        if (key) return new MapTilerGeocoder(key);
        new Logger(PlacesModule.name).warn(
          'MAPTILER_API_KEY is not set: address search uses the built-in Uyo places list.',
        );
        return new StaticGeocoder();
      },
    },
    { provide: DistanceService, useClass: StraightLineDistanceService },
    PlacesService,
    PlacesRateLimitGuard,
  ],
  exports: [DistanceService],
})
export class PlacesModule {}
