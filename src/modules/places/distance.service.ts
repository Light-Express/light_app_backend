import { Injectable } from '@nestjs/common';
import { estimatedDrivingKm } from '../../common/geo';
import type { Coordinates } from '../../domain';

/**
 * Driving distance between two points, used by orders for pricing. Orders depend on this class
 * only, so a routing API (OSRM, Mapbox) can replace the estimate without touching them.
 */
export abstract class DistanceService {
  abstract drivingKm(from: Coordinates, to: Coordinates): Promise<number>;
}

/** Straight line × 1.3, rounded to 0.1 km: the same estimate the app shows. */
@Injectable()
export class StraightLineDistanceService extends DistanceService {
  drivingKm(from: Coordinates, to: Coordinates): Promise<number> {
    return Promise.resolve(estimatedDrivingKm(from, to));
  }
}
