/** Status names are shared by Light Express, Light Rider and Light Admin: never rename them. */
export const ORDER_STATUSES = [
  'PENDING_PAYMENT',
  'SCHEDULED',
  'SEARCHING_RIDER',
  'UNASSIGNED',
  'RIDER_ASSIGNED',
  'AT_PICKUP',
  'IN_TRANSIT',
  'COMPLETED',
  'PARTIALLY_COMPLETED',
  'CANCELLED',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const STOP_STATUSES = [
  'PENDING',
  'EN_ROUTE',
  'ARRIVED',
  'DELIVERED',
  'FAILED',
  'RETURNED',
] as const;
export type StopStatus = (typeof STOP_STATUSES)[number];

export const STOP_TYPES = ['PICKUP', 'DROPOFF'] as const;
export type StopType = (typeof STOP_TYPES)[number];

export const DELIVERY_TYPES = ['STANDARD', 'EXPRESS'] as const;
export type DeliveryType = (typeof DELIVERY_TYPES)[number];

export const PACKAGE_CATEGORIES = [
  'Documents',
  'Clothing',
  'Electronics',
  'Food',
  'Gift',
  'Marketplace item',
  'Other',
] as const;
export type PackageCategory = (typeof PACKAGE_CATEGORIES)[number];

export const PACKAGE_SIZES = ['SMALL', 'MEDIUM', 'LARGE'] as const;
export type PackageSize = (typeof PACKAGE_SIZES)[number];
