/** BUSY = on a job. Set by dispatch, never by the rider. */
export const RIDER_STATUSES = ['OFFLINE', 'ONLINE', 'BUSY'] as const;
export type RiderStatus = (typeof RIDER_STATUSES)[number];

export const OFFER_STATUSES = [
  'OFFERED',
  'ACCEPTED',
  'DECLINED',
  'EXPIRED',
] as const;
export type OfferStatus = (typeof OFFER_STATUSES)[number];
