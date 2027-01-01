import { Global, Logger, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PAYMENT_GATEWAY } from '../../common/ports/payment-gateway.port';
import type { Env } from '../../config/env';
import { EmailModule } from '../email/email.module';
import { OrdersModule } from '../orders/orders.module';
import { UsersModule } from '../users/users.module';
import { CardsController } from './cards.controller';
import { CardsService } from './cards.service';
import { Invoice } from './entities/invoice.entity';
import { InvoiceProcessor } from './invoice.processor';
import { INVOICE_DELAY_MS, InvoicesService } from './invoices.service';
import { Payment } from './entities/payment.entity';
import { SavedCard } from './entities/saved-card.entity';
import { WebhookEvent } from './entities/webhook-event.entity';
import { PaymentsController } from './payments.controller';
import { PaymentsJobs } from './payments.jobs';
import { PaymentsService } from './payments.service';
import { PaystackWebhookService } from './paystack-webhook.service';
import { FakePaystack } from './paystack/fake.adapter';
import { PaystackHttpClient } from './paystack/paystack.adapter';
import { PaystackClient } from './paystack/paystack.port';
import { WebhooksController } from './webhooks.controller';

/**
 * Owns /payments/verify, /webhooks/paystack, /me/cards, refunds and invoices (made 20 s after a
 * successful payment and emailed). The only code that talks to Paystack.
 *
 * Global so the `PAYMENT_GATEWAY` port reaches orders (and later subscriptions and credit)
 * without them importing this module, which imports `OrdersModule` for the verify response.
 */
@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([Payment, Invoice, SavedCard, WebhookEvent]),
    UsersModule,
    OrdersModule,
    EmailModule,
  ],
  controllers: [PaymentsController, CardsController, WebhooksController],
  providers: [
    {
      provide: PaystackClient,
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const secretKey = config.get('PAYSTACK_SECRET_KEY', { infer: true });
        const publicKey = config.get('PAYSTACK_PUBLIC_KEY', { infer: true });
        if (secretKey) return new PaystackHttpClient(secretKey, publicKey);
        // Only tests may use the fake: it approves every payment. The env check already refuses
        // to start anywhere else without a key; this guards against that check being bypassed.
        if (config.get('NODE_ENV', { infer: true }) !== 'test') {
          throw new Error(
            'PAYSTACK_SECRET_KEY is not set. Only NODE_ENV=test may use the fake Paystack.',
          );
        }
        new Logger(PaymentsModule.name).warn(
          'PAYSTACK_SECRET_KEY is not set: tests use a fake Paystack that approves every payment.',
        );
        return new FakePaystack();
      },
    },
    CardsService,
    PaymentsService,
    PaystackWebhookService,
    PaymentsJobs,
    InvoicesService,
    InvoiceProcessor,
    { provide: INVOICE_DELAY_MS, useValue: 20_000 },
    { provide: PAYMENT_GATEWAY, useExisting: PaymentsService },
  ],
  exports: [PAYMENT_GATEWAY, PaymentsService],
})
export class PaymentsModule {}
