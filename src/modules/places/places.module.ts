import { Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppConfigModule } from '../app-config/app-config.module';
import { DistanceService } from './distance/distance.port';
import { StraightLineDistanceService } from './distance/straight-line.adapter';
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
 * Owns /places/autocomplete and /places/reverse (proxies MapTiler, Uyo only) and exports
 * `DistanceService` for orders.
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
    { provide: DistanceService, useClass: StraightLineDistanceService },
    LandmarksService,
    PlacesService,
    PlacesRateLimitGuard,
  ],
  exports: [DistanceService],
})
export class PlacesModule {}
