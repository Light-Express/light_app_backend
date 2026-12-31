import { Injectable } from '@nestjs/common';
import { AssignmentStrategy, type AssignmentInput } from './assignment.port';
import { chooseRider, nearestRiders } from './dispatch.rules';
import type { OfferChoice } from './dispatch.rules';

/** Nearest free rider within the dispatch radius, one at a time. */
@Injectable()
export class NearestRiderStrategy extends AssignmentStrategy {
  next(input: AssignmentInput): OfferChoice | null {
    const ranked = nearestRiders(
      input.freeRiders,
      input.pickup,
      input.settings.radiusKm,
    );
    return chooseRider(input.offers, ranked, input.settings, input.now);
  }
}
