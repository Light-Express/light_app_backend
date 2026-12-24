import type { Coordinates } from '../../../domain';
import type { DispatchSettings } from '../../app-config/app-config.types';
import type { OfferChoice, OfferRecord, RiderPosition } from './dispatch.rules';

export interface AssignmentInput {
  pickup: Coordinates;
  /** Riders who are online, recently seen and not asked about another order right now. */
  freeRiders: RiderPosition[];
  /** Every offer made for this order so far. */
  offers: OfferRecord[];
  settings: DispatchSettings;
  now: Date;
}

/** Decides which rider is asked to take an order next. Swap it to change how riders are chosen. */
export abstract class AssignmentStrategy {
  /** The rider to ask, or `null` to wait (an offer is open, nobody is near, or a round just ended). */
  abstract next(input: AssignmentInput): OfferChoice | null;
}
