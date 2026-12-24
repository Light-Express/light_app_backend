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
import { OrdersController } from './orders.controller';
import { OrdersService } from './orders.service';
import { QuotesService } from './quotes.service';

/**
 * Owns /orders: quote, create, list, detail, cancel, rating and app feedback.
 *
 * Payments, Light Credit and notifications are reached through ports in `common/ports`, which
 * those modules provide once they exist. Exports `OrderLifecycleService` (riders, admin and jobs
 * change status through it) and `OrdersService` (account deletion asks about orders in progress).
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
  ],
  exports: [
    OrdersService,
    OrderLifecycleService,
    QuotesService,
    DeliveryService,
  ],
})
export class OrdersModule {}
