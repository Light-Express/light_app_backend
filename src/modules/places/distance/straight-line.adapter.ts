import { Injectable } from '@nestjs/common';
import { estimatedDrivingKm } from '../../../common/geo';
import type { Coordinates } from '../../../domain';
import { DistanceService } from './distance.port';

/** Straight line × 1.3, rounded to 0.1 km: the same estimate the app shows. */
@Injectable()
export class StraightLineDistanceService extends DistanceService {
  drivingKm(from: Coordinates, to: Coordinates): Promise<number> {
    return Promise.resolve(estimatedDrivingKm(from, to));
  }
}
