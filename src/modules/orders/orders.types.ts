import type { PaymentCheckout } from '../../common/ports/payment-gateway.port';
import type {
  DeliveryType,
  OrderStatus,
  PackageCategory,
  PackageSize,
  PaymentStatus,
  StopStatus,
  StopType,
} from '../../domain';
import type { AppliedPlan } from '../pricing/pricing.types';

/** Shapes the app reads (`shared/types/domain.ts`). Money is whole naira. */

export const ORDER_TABS = [
  'active',
  'all',
  'scheduled',
  'completed',
  'cancelled',
] as const;
export type OrdersTab = (typeof ORDER_TABS)[number];

export interface QuoteStopResponse {
  clientId: string;
  /** 1 = nearest drop to the pickup. */
  sequence: number;
  distanceKm: number;
  price: number;
}

export interface QuoteResponse {
  quoteId: string;
  expiresAt: string;
  deliveryType: DeliveryType;
  stops: QuoteStopResponse[];
  subtotal: number;
  discount: number;
  total: number;
  currency: 'NGN';
  etaMinutes?: number;
  /** Standard delivery at a Light plan's rates. */
  planApplied?: AppliedPlan;
}

export interface PackageDetails {
  category: PackageCategory;
  size: PackageSize;
  description: string;
  fragile: boolean;
  photoUri?: string;
  declaredValue?: number;
}

export interface OrderStopResponse {
  id: string;
  type: StopType;
  /** Pickup is 0; drops are 1, 2, … nearest first. */
  sequence: number;
  address: string;
  lat: number;
  lng: number;
  distanceFromPickupKm: number;
  price: number;
  contactName: string;
  contactPhone: string;
  notes?: string;
  status: StopStatus;
  /** Only the sender sees it, never the rider. */
  deliveryOtp?: string;
  podPhotoUrl?: string;
  receivedBy?: string;
  completedAt?: string;
  failReason?: string;
}

export interface OrderEventResponse {
  id: string;
  status: OrderStatus | StopStatus;
  stopId?: string;
  label: string;
  createdAt: string;
}

export interface RiderResponse {
  id: string;
  name: string;
  phone: string;
  photoUrl: string | null;
  vehicle: string;
  plateNumber: string;
  rating: number;
}

export interface RiderLocationResponse {
  lat: number;
  lng: number;
  heading?: number;
  at: string;
}

export interface RefundInfo {
  status: Extract<PaymentStatus, 'REFUND_PENDING' | 'REFUNDED'>;
  amount: number;
}

export interface OrderRatingResponse {
  stars: number;
  tags: string[];
  comment?: string;
}

export interface OrderResponse {
  id: string;
  /** "LX-10293" */
  code: string;
  status: OrderStatus;
  deliveryType: DeliveryType;
  scheduledFor: string | null;
  createdAt: string;
  package: PackageDetails;
  /** Pickup first, then drops by sequence. */
  stops: OrderStopResponse[];
  subtotal: number;
  discount: number;
  total: number;
  paymentStatus: PaymentStatus;
  paymentMethod?: string;
  creditUsed?: number;
  creditReturned?: number;
  rider: RiderResponse | null;
  riderLocation: RiderLocationResponse | null;
  etaMinutes?: number;
  events: OrderEventResponse[];
  refund?: RefundInfo;
  rating?: OrderRatingResponse;
  appFeedback?: string;
  cancelReason?: string;
  trackingToken: string;
  closedAt?: string;
}

/** POST /orders. `payment` is what is left to pay by card, or `null` when nothing is. */
export interface CreateOrderResponse {
  order: OrderResponse;
  payment: PaymentCheckout | null;
  credit?: { applied: number; remainder: number };
}
