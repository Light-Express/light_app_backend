import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { CacheModule } from './common/cache/cache.module';
import { HttpModule } from './common/http.module';
import { JobsModule } from './common/jobs/jobs.module';
import { QueuesModule } from './common/queues/queues.module';
import { loggerModule } from './common/logger.module';
import { SecurityModule } from './common/security/security.module';
import { validateEnv } from './config/env';
import { DatabaseModule } from './database/database.module';
import { AccountModule } from './modules/account/account.module';
import { AddressesModule } from './modules/addresses/addresses.module';
import { AppConfigModule } from './modules/app-config/app-config.module';
import { AuthModule } from './modules/auth/auth.module';
import { ContentModule } from './modules/content/content.module';
import { CreditModule } from './modules/credit/credit.module';
import { EmailModule } from './modules/email/email.module';
import { HealthModule } from './modules/health/health.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { OrdersModule } from './modules/orders/orders.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { PlacesModule } from './modules/places/places.module';
import { PricingModule } from './modules/pricing/pricing.module';
import { PromosModule } from './modules/promos/promos.module';
import { ReferralsModule } from './modules/referrals/referrals.module';
import { RidersModule } from './modules/riders/riders.module';
import { SubscriptionsModule } from './modules/subscriptions/subscriptions.module';
import { SupportModule } from './modules/support/support.module';
import { TrackingModule } from './modules/tracking/tracking.module';
import { UsersModule } from './modules/users/users.module';
import { WaitlistModule } from './modules/waitlist/waitlist.module';

@Module({
  imports: [
    // Infrastructure
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: validateEnv,
    }),
    loggerModule,
    // "Something happened" between modules (payment succeeded, order status changed).
    EventEmitterModule.forRoot(),
    JobsModule,
    // BullMQ queues on Redis: emails and invoices.
    QueuesModule,
    HttpModule,
    SecurityModule,
    DatabaseModule,
    CacheModule,
    EmailModule,
    HealthModule,

    // Identity and account
    AuthModule,
    UsersModule,
    AccountModule,
    AddressesModule,

    // Booking and delivery
    AppConfigModule,
    PlacesModule,
    PricingModule,
    PromosModule,
    OrdersModule,
    RidersModule,
    TrackingModule,

    // Money
    PaymentsModule,
    SubscriptionsModule,
    CreditModule,

    // Engagement and help
    NotificationsModule,
    SupportModule,
    ContentModule,
    ReferralsModule,
    WaitlistModule,
  ],
})
export class AppModule {}
