import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  DELIVERY_TYPES,
  type DeliveryType,
  ORDER_STATUSES,
  type OrderStatus,
  STOP_STATUSES,
  STOP_TYPES,
  type StopStatus,
  type StopType,
} from '../../../domain';
import { MAX_OTP_ATTEMPTS } from '../delivery.rules';
import type { OrderStop } from '../entities/order-stop.entity';
import type { Order } from '../entities/order.entity';
import type {
  AdminOrderResponse,
  OrderCustomer,
  OrderResponse,
  RiderOrderResponse,
  RiderStopResponse,
} from '../orders.types';
import {
  OrderDto,
  PackageDetailsDto,
  toPackageDetails,
} from './order.response';

// ───────────────────────────── Mappers ─────────────────────────────

function toRiderStop(stop: OrderStop): RiderStopResponse {
  return {
    id: stop.id,
    type: stop.type,
    sequence: stop.sequence,
    address: stop.address,
    lat: stop.lat,
    lng: stop.lng,
    contactName: stop.contactName,
    contactPhone: stop.contactPhone,
    notes: stop.notes ?? undefined,
    status: stop.status,
    receivedBy: stop.receivedBy ?? undefined,
    completedAt: stop.completedAt?.toISOString(),
    failReason: stop.failReason ?? undefined,
    otpLocked: stop.otpAttempts >= MAX_OTP_ATTEMPTS,
  };
}

/** The order as its rider sees it: never the delivery codes. Expects `stops` to be loaded. */
export function toRiderOrderResponse(order: Order): RiderOrderResponse {
  const stops = [...(order.stops ?? [])].sort(
    (a, b) => a.sequence - b.sequence,
  );
  return {
    id: order.id,
    code: order.code,
    status: order.status,
    deliveryType: order.deliveryType,
    createdAt: order.createdAt.toISOString(),
    package: toPackageDetails(order),
    stops: stops.map((stop) => toRiderStop(stop)),
    paymentMethod: order.paymentMethod ?? undefined,
    etaMinutes: order.etaMinutes ?? undefined,
  };
}

/** The customer's view plus who ordered it. Expects `user` to be loaded. */
export function toAdminOrderResponse(
  order: Order,
  view: OrderResponse,
): AdminOrderResponse {
  const customer: OrderCustomer = {
    id: order.userId,
    fullName: order.user?.fullName ?? '',
    email: order.user?.email ?? '',
    phone: order.user?.phone ?? '',
  };
  return {
    order: view,
    customer,
    riderId: order.riderId,
    searchingSince: order.searchingSince?.toISOString(),
  };
}

// ───────────────────────────── OpenAPI schemas ─────────────────────────────

class RiderStopDto implements RiderStopResponse {
  @ApiProperty({ type: String, format: 'uuid' })
  id: string;

  @ApiProperty({ enum: STOP_TYPES })
  type: StopType;

  @ApiProperty({
    type: Number,
    description: 'Pickup is 0; visit drops 1, 2, … in order',
  })
  sequence: number;

  @ApiProperty({ type: String })
  address: string;

  @ApiProperty({ type: Number })
  lat: number;

  @ApiProperty({ type: Number })
  lng: number;

  @ApiProperty({ type: String })
  contactName: string;

  @ApiProperty({ type: String })
  contactPhone: string;

  @ApiPropertyOptional({ type: String })
  notes?: string;

  @ApiProperty({ enum: STOP_STATUSES })
  status: StopStatus;

  @ApiPropertyOptional({ type: String })
  receivedBy?: string;

  @ApiPropertyOptional({ type: String, format: 'date-time' })
  completedAt?: string;

  @ApiPropertyOptional({ type: String })
  failReason?: string;

  @ApiProperty({
    type: Boolean,
    description: '5 wrong delivery codes: support has to unlock the drop',
  })
  otpLocked: boolean;
}

export class RiderOrderDto implements RiderOrderResponse {
  @ApiProperty({ type: String, format: 'uuid' })
  id: string;

  @ApiProperty({ type: String, example: 'LX-10293' })
  code: string;

  @ApiProperty({ enum: ORDER_STATUSES })
  status: OrderStatus;

  @ApiProperty({ enum: DELIVERY_TYPES })
  deliveryType: DeliveryType;

  @ApiProperty({ type: String, format: 'date-time' })
  createdAt: string;

  @ApiProperty({ type: PackageDetailsDto })
  package: PackageDetailsDto;

  @ApiProperty({ type: [RiderStopDto] })
  stops: RiderStopDto[];

  @ApiPropertyOptional({ type: String, example: 'Paystack' })
  paymentMethod?: string;

  @ApiPropertyOptional({ type: Number })
  etaMinutes?: number;
}

class OrderCustomerDto implements OrderCustomer {
  @ApiProperty({ type: String, format: 'uuid' })
  id: string;

  @ApiProperty({ type: String })
  fullName: string;

  @ApiProperty({ type: String })
  email: string;

  @ApiProperty({ type: String })
  phone: string;
}

export class AdminOrderDto implements AdminOrderResponse {
  @ApiProperty({ type: OrderDto })
  order: OrderDto;

  @ApiProperty({ type: OrderCustomerDto })
  customer: OrderCustomerDto;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  riderId: string | null;

  @ApiPropertyOptional({ type: String, format: 'date-time' })
  searchingSince?: string;
}

export class AdminOrderPageDto {
  @ApiProperty({ type: [AdminOrderDto] })
  items: AdminOrderDto[];

  @ApiProperty({ type: Number, example: 1 })
  page: number;

  @ApiProperty({ type: Boolean })
  hasMore: boolean;
}
