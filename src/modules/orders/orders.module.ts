import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppConfigModule } from '../app-config/app-config.module';
import { PlacesModule } from '../places/places.module';
import { PricingModule } from '../pricing/pricing.module';
import { PromosModule } from '../promos/promos.module';
import { OrderEvent } from './entities/order-event.entity';
import { OrderRating } from './entities/order-rating.entity';
import { OrderStop } from './entities/order-stop.entity';
import { Order } from './entities/order.entity';
import { Quote } from './entities/quote.entity';
import { DeliveryService } from './delivery.service';
import { OrderLifecycleService } from './order-lifecycle.service';
import { OrderViews } from './order-views.service';
import { OrdersAdminService } from './orders-admin.service';
import { OrdersController } from './orders.controller';
import { OrdersJobs } from './orders.jobs';
import { OrdersService } from './orders.service';
import { QuotesService } from './quotes.service';

/**
 * Owns /orders: quote, create, list, detail, cancel, rating and app feedback.
 *
 * Payments, Light Credit, notifications and rider details are reached through ports in
 * `common/ports`, which those modules provide. Exports `OrderLifecycleService` (every status
 * change), `DeliveryService` (the rider's steps), `OrdersAdminService` (support) and
 * `OrdersService` (account deletion asks about orders in progress).
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Quote,
      Order,
      OrderStop,
      OrderEvent,
      OrderRating,
    ]),
    AppConfigModule,
    PlacesModule,
    PricingModule,
    PromosModule,
  ],
  controllers: [OrdersController],
  providers: [
    QuotesService,
    OrdersService,
    OrderLifecycleService,
    OrderViews,
    DeliveryService,
    OrdersAdminService,
    OrdersJobs,
  ],
  exports: [
    OrdersService,
    OrderLifecycleService,
    QuotesService,
    DeliveryService,
    OrdersAdminService,
  ],
})
export class OrdersModule {}
