import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  DELIVERY_TYPES,
  type DeliveryType,
  ORDER_STATUSES,
  type OrderStatus,
  PACKAGE_CATEGORIES,
  PACKAGE_SIZES,
  type PackageCategory,
  type PackageSize,
  PAYMENT_STATUSES,
  type PaymentStatus,
  PLAN_CODES,
  type PlanCode,
  STOP_STATUSES,
  STOP_TYPES,
  type StopStatus,
  type StopType,
} from '../../../domain';
import type { AppliedPlan } from '../../pricing/pricing.types';
import type { OrderEvent } from '../entities/order-event.entity';
import type { OrderStop } from '../entities/order-stop.entity';
import type { Order } from '../entities/order.entity';
import type { Quote } from '../entities/quote.entity';
import type {
  CreateOrderResponse,
  OrderEventResponse,
  OrderRatingResponse,
  OrderResponse,
  OrderStopResponse,
  PackageDetails,
  QuoteResponse,
  QuoteStopResponse,
  RefundInfo,
  RiderLocationResponse,
  RiderResponse,
} from '../orders.types';

// ───────────────────────────── Mappers ─────────────────────────────
// `undefined` fields are dropped from the JSON, as the app's optional fields expect.

export function toQuoteResponse(quote: Quote): QuoteResponse {
  return {
    quoteId: quote.id,
    expiresAt: quote.expiresAt.toISOString(),
    deliveryType: quote.deliveryType,
    stops: quote.stops,
    subtotal: quote.subtotal,
    discount: quote.discount,
    total: quote.total,
    currency: 'NGN',
    etaMinutes: quote.etaMinutes ?? undefined,
    planApplied: quote.planApplied ?? undefined,
  };
}

/** `readOtp` decrypts a stored delivery code; only the order's owner gets this view. */
function toStopResponse(
  stop: OrderStop,
  readOtp: (stored: string) => string,
): OrderStopResponse {
  return {
    id: stop.id,
    type: stop.type,
    sequence: stop.sequence,
    address: stop.address,
    lat: stop.lat,
    lng: stop.lng,
    distanceFromPickupKm: stop.distanceFromPickupKm,
    price: stop.price,
    contactName: stop.contactName,
    contactPhone: stop.contactPhone,
    notes: stop.notes ?? undefined,
    status: stop.status,
    deliveryOtp: stop.deliveryOtpEnc ? readOtp(stop.deliveryOtpEnc) : undefined,
    podPhotoUrl: stop.podPhotoUrl ?? undefined,
    receivedBy: stop.receivedBy ?? undefined,
    completedAt: stop.completedAt?.toISOString(),
    failReason: stop.failReason ?? undefined,
  };
}

function toEventResponse(event: OrderEvent): OrderEventResponse {
  return {
    id: event.id,
    status: event.status,
    stopId: event.stopId ?? undefined,
    label: event.label,
    createdAt: event.createdAt.toISOString(),
  };
}

function toRefund(order: Order): RefundInfo | undefined {
  if (order.refundAmount === null) return undefined;
  const status =
    order.paymentStatus === 'REFUNDED' ? 'REFUNDED' : 'REFUND_PENDING';
  return { status, amount: order.refundAmount };
}

export function toPackageDetails(order: Order): PackageDetails {
  return {
    category: order.package.category,
    size: order.package.size,
    description: order.package.description,
    fragile: order.package.fragile,
    photoUri: order.packagePhotoUrl ?? undefined,
    declaredValue: order.package.declaredValue,
  };
}

/** The order as its owner sees it. Expects `stops`, `events` and `rating` to be loaded. */
export function toOrderResponse(
  order: Order,
  readOtp: (stored: string) => string,
  rider: {
    profile: RiderResponse;
    location: RiderLocationResponse | null;
  } | null,
): OrderResponse {
  const stops = [...(order.stops ?? [])].sort(
    (a, b) => a.sequence - b.sequence,
  );
  const events = [...(order.events ?? [])].sort(
    (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
  );
  const rating = order.rating
    ? {
        stars: order.rating.stars,
        tags: order.rating.tags,
        comment: order.rating.comment ?? undefined,
      }
    : undefined;

  return {
    id: order.id,
    code: order.code,
    status: order.status,
    deliveryType: order.deliveryType,
    scheduledFor: order.scheduledFor?.toISOString() ?? null,
    createdAt: order.createdAt.toISOString(),
    package: toPackageDetails(order),
    stops: stops.map((stop) => toStopResponse(stop, readOtp)),
    subtotal: order.subtotal,
    discount: order.discount,
    total: order.total,
    paymentStatus: order.paymentStatus,
    paymentMethod: order.paymentMethod ?? undefined,
    creditUsed: order.creditUsed > 0 ? order.creditUsed : undefined,
    creditReturned: order.creditReturned ?? undefined,
    rider: rider ? rider.profile : null,
    riderLocation: rider ? rider.location : null,
    etaMinutes: order.etaMinutes ?? undefined,
    events: events.map((event) => toEventResponse(event)),
    refund: toRefund(order),
    rating,
    appFeedback: order.appFeedback ?? undefined,
    cancelReason: order.cancelReason ?? undefined,
    trackingToken: order.trackingToken,
    closedAt: order.closedAt?.toISOString(),
  };
}

// ───────────────────────────── OpenAPI schemas ─────────────────────────────
// `implements` keeps each schema in step with its type.

class AppliedPlanDto implements AppliedPlan {
  @ApiProperty({ enum: PLAN_CODES, example: 'BASIC' })
  code: PlanCode;

  @ApiProperty({ type: String, example: 'Light Basic' })
  name: string;
}

export class QuoteStopDto implements QuoteStopResponse {
  @ApiProperty({ type: String, example: 'd1' })
  clientId: string;

  @ApiProperty({ type: Number, example: 1, description: '1 = nearest' })
  sequence: number;

  @ApiProperty({ type: Number, format: 'double', example: 2.4 })
  distanceKm: number;

  @ApiProperty({ type: Number, example: 1500 })
  price: number;
}

export class QuoteDto implements QuoteResponse {
  @ApiProperty({ type: String, format: 'uuid' })
  quoteId: string;

  @ApiProperty({ type: String, format: 'date-time' })
  expiresAt: string;

  @ApiProperty({ enum: DELIVERY_TYPES })
  deliveryType: DeliveryType;

  @ApiProperty({ type: [QuoteStopDto], description: 'Nearest first' })
  stops: QuoteStopDto[];

  @ApiProperty({ type: Number, example: 2100 })
  subtotal: number;

  @ApiProperty({ type: Number, example: 210 })
  discount: number;

  @ApiProperty({ type: Number, example: 1890 })
  total: number;

  @ApiProperty({ type: String, enum: ['NGN'] })
  currency: 'NGN';

  @ApiPropertyOptional({ type: Number, example: 150 })
  etaMinutes?: number;

  @ApiPropertyOptional({
    type: AppliedPlanDto,
    description: 'Standard delivery at a Light plan’s rates',
  })
  planApplied?: AppliedPlanDto;
}

export class PackageDetailsDto implements PackageDetails {
  @ApiProperty({ enum: PACKAGE_CATEGORIES })
  category: PackageCategory;

  @ApiProperty({ enum: PACKAGE_SIZES })
  size: PackageSize;

  @ApiProperty({ type: String })
  description: string;

  @ApiProperty({ type: Boolean })
  fragile: boolean;

  @ApiPropertyOptional({ type: String, format: 'uri' })
  photoUri?: string;

  @ApiPropertyOptional({ type: Number })
  declaredValue?: number;
}

class OrderStopDto implements OrderStopResponse {
  @ApiProperty({ type: String, format: 'uuid' })
  id: string;

  @ApiProperty({ enum: STOP_TYPES })
  type: StopType;

  @ApiProperty({
    type: Number,
    description: 'Pickup 0, then drops nearest first',
  })
  sequence: number;

  @ApiProperty({ type: String })
  address: string;

  @ApiProperty({ type: Number, format: 'double' })
  lat: number;

  @ApiProperty({ type: Number, format: 'double' })
  lng: number;

  @ApiProperty({ type: Number, format: 'double' })
  distanceFromPickupKm: number;

  @ApiProperty({ type: Number })
  price: number;

  @ApiProperty({ type: String })
  contactName: string;

  @ApiProperty({ type: String })
  contactPhone: string;

  @ApiPropertyOptional({ type: String })
  notes?: string;

  @ApiProperty({ enum: STOP_STATUSES })
  status: StopStatus;

  @ApiPropertyOptional({
    type: String,
    example: '482913',
    description: 'Drops only; the sender gives it to the recipient',
  })
  deliveryOtp?: string;

  @ApiPropertyOptional({ type: String, format: 'uri' })
  podPhotoUrl?: string;

  @ApiPropertyOptional({ type: String })
  receivedBy?: string;

  @ApiPropertyOptional({ type: String, format: 'date-time' })
  completedAt?: string;

  @ApiPropertyOptional({ type: String })
  failReason?: string;
}

class OrderEventDto implements OrderEventResponse {
  @ApiProperty({ type: String, format: 'uuid' })
  id: string;

  @ApiProperty({ enum: [...ORDER_STATUSES, ...STOP_STATUSES] })
  status: OrderStatus | StopStatus;

  @ApiPropertyOptional({ type: String, format: 'uuid' })
  stopId?: string;

  @ApiProperty({ type: String, example: 'Order placed' })
  label: string;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt: string;
}

export class RiderDto implements RiderResponse {
  @ApiProperty({ type: String, format: 'uuid' })
  id: string;

  @ApiProperty({ type: String })
  name: string;

  @ApiProperty({ type: String })
  phone: string;

  @ApiProperty({ type: String, format: 'uri', nullable: true })
  photoUrl: string | null;

  @ApiProperty({ type: String })
  vehicle: string;

  @ApiProperty({ type: String })
  plateNumber: string;

  @ApiProperty({ type: Number, format: 'double' })
  rating: number;
}

class RiderLocationDto implements RiderLocationResponse {
  @ApiProperty({ type: Number, format: 'double' })
  lat: number;

  @ApiProperty({ type: Number, format: 'double' })
  lng: number;

  @ApiPropertyOptional({ type: Number })
  heading?: number;

  @ApiProperty({ type: String, format: 'date-time' })
  at: string;
}

class RefundDto implements RefundInfo {
  @ApiProperty({ type: String, enum: ['REFUND_PENDING', 'REFUNDED'] })
  status: 'REFUND_PENDING' | 'REFUNDED';

  @ApiProperty({ type: Number })
  amount: number;
}

class OrderRatingDto implements OrderRatingResponse {
  @ApiProperty({ type: Number, minimum: 1, maximum: 5 })
  stars: number;

  @ApiProperty({ type: [String] })
  tags: string[];

  @ApiPropertyOptional({ type: String })
  comment?: string;
}

export class OrderDto implements OrderResponse {
  @ApiProperty({ type: String, format: 'uuid' })
  id: string;

  @ApiProperty({ type: String, example: 'LX-10293' })
  code: string;

  @ApiProperty({ enum: ORDER_STATUSES })
  status: OrderStatus;

  @ApiProperty({ enum: DELIVERY_TYPES })
  deliveryType: DeliveryType;

  @ApiProperty({ type: String, format: 'date-time', nullable: true })
  scheduledFor: string | null;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt: string;

  @ApiProperty({ type: PackageDetailsDto })
  package: PackageDetailsDto;

  @ApiProperty({ type: [OrderStopDto], description: 'Pickup first' })
  stops: OrderStopDto[];

  @ApiProperty({ type: Number })
  subtotal: number;

  @ApiProperty({ type: Number })
  discount: number;

  @ApiProperty({ type: Number })
  total: number;

  @ApiProperty({ enum: PAYMENT_STATUSES })
  paymentStatus: PaymentStatus;

  @ApiPropertyOptional({ type: String, example: 'Paystack' })
  paymentMethod?: string;

  @ApiPropertyOptional({ type: Number })
  creditUsed?: number;

  @ApiPropertyOptional({ type: Number })
  creditReturned?: number;

  @ApiProperty({ type: RiderDto, nullable: true })
  rider: RiderDto | null;

  @ApiProperty({ type: RiderLocationDto, nullable: true })
  riderLocation: RiderLocationDto | null;

  @ApiPropertyOptional({ type: Number })
  etaMinutes?: number;

  @ApiProperty({ type: [OrderEventDto], description: 'Oldest first' })
  events: OrderEventDto[];

  @ApiPropertyOptional({ type: RefundDto })
  refund?: RefundDto;

  @ApiPropertyOptional({ type: OrderRatingDto })
  rating?: OrderRatingDto;

  @ApiPropertyOptional({ type: String })
  appFeedback?: string;

  @ApiPropertyOptional({ type: String })
  cancelReason?: string;

  @ApiProperty({ type: String })
  trackingToken: string;

  @ApiPropertyOptional({ type: String, format: 'date-time' })
  closedAt?: string;
}

class PaymentCheckoutDto {
  @ApiProperty({ type: String })
  reference: string;

  @ApiProperty({ type: Number, description: 'Naira still to pay by card' })
  amount: number;

  @ApiProperty({ type: String })
  publicKey: string;

  @ApiPropertyOptional({ type: String })
  accessCode?: string;

  @ApiPropertyOptional({ type: String, format: 'uri' })
  authorizationUrl?: string;
}

class CreditUseDto {
  @ApiProperty({ type: Number })
  applied: number;

  @ApiProperty({ type: Number })
  remainder: number;
}

export class CreateOrderResultDto implements CreateOrderResponse {
  @ApiProperty({ type: OrderDto })
  order: OrderDto;

  @ApiProperty({
    type: PaymentCheckoutDto,
    nullable: true,
    description: '`null` when nothing is left to pay by card',
  })
  payment: PaymentCheckoutDto | null;

  @ApiPropertyOptional({ type: CreditUseDto })
  credit?: CreditUseDto;
}

export class OrderPageDto {
  @ApiProperty({ type: [OrderDto] })
  items: OrderDto[];

  @ApiProperty({ type: Number, example: 1 })
  page: number;

  @ApiProperty({ type: Boolean })
  hasMore: boolean;
}
