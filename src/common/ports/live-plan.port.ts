import type { PlanCode } from '../../domain';

/**
 * Who is on a Light plan right now, and at what rates. `pricing` reads it; `subscriptions`
 * provides it (`{ provide: LIVE_PLAN_PROVIDER, useExisting: SubscriptionsService }`).
 *
 * The token lives here, outside both modules, so neither imports the other: no cycle and no
 * `forwardRef`. Until subscriptions exists nothing provides it and nobody gets plan rates.
 */
export const LIVE_PLAN_PROVIDER = Symbol('LIVE_PLAN_PROVIDER');

export interface LivePlan {
  code: PlanCode;
  name: string;
  /** Charge for the first stop of a Standard trip. */
  baseCharge: number;
  /** Charge for each additional stop. */
  extraStopCharge: number;
}

export interface LivePlanProvider {
  /** The user's plan while its rates apply (active, or in its grace period), else `null`. */
  livePlan(userId: string): Promise<LivePlan | null>;
}
