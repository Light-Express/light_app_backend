import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppConfigModule } from '../app-config/app-config.module';
import { DistanceService } from './distance/distance.port';
import { NoRoutingProvider } from './routing/no-routing.adapter';
import { OpenRouteServiceProvider } from './routing/ors.adapter';
import { RoadRoutingService } from './routing/road-routing.service';
import { RoutingProvider } from './routing/routing.port';
import { GeocodingProvider } from './geocoding/geocoding.port';
import { FallbackGeocoder } from './geocoding/fallback.adapter';
import { MapTilerGeocoder } from './geocoding/maptiler.adapter';
import { PhotonGeocoder } from './geocoding/photon.adapter';
import { StaticGeocoder } from './geocoding/static.adapter';
import { Landmark } from './entities/landmark.entity';
import { LandmarksService } from './landmarks/landmarks.service';
import { PlacesController } from './places.controller';
import { PlacesRateLimitGuard } from './places.rate-limit';
import { PlacesService } from './places.service';

/**
 * Owns /places/autocomplete, /places/reverse and /places/route (road routes), and exports
 * `DistanceService` (real driving distance) for orders.
 */
@Module({
  imports: [AppConfigModule, TypeOrmModule.forFeature([Landmark])],
  controllers: [PlacesController],
  providers: [
    {
      provide: GeocodingProvider,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const key = config.get('MAPTILER_API_KEY', { infer: true });
        const photon = config.get('PHOTON_URL', { infer: true });
        if (key) {
          const maptiler = new MapTilerGeocoder(key);
          return photon
            ? new FallbackGeocoder(maptiler, new PhotonGeocoder(photon))
            : maptiler;
        }
        new Logger(PlacesModule.name).warn(
          'MAPTILER_API_KEY is not set: address search uses the built-in Uyo places list.',
        );
        return new StaticGeocoder();
      },
    },
    {
      provide: RoutingProvider,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const key = config.get('ORS_API_KEY', { infer: true });
        if (key) {
          return new OpenRouteServiceProvider(
            key,
            config.get('ORS_URL', { infer: true }),
          );
        }
        new Logger(PlacesModule.name).warn(
          'ORS_API_KEY is not set: routes are straight-line estimates, not real roads.',
        );
        return new NoRoutingProvider();
      },
    },
    RoadRoutingService,
    { provide: DistanceService, useExisting: RoadRoutingService },
    LandmarksService,
    PlacesService,
    PlacesRateLimitGuard,
  ],
  exports: [DistanceService],
})
export class PlacesModule {}
