import { Module } from '@nestjs/common';

/** Owns /payments/verify, /webhooks/paystack, /me/cards and refunds. The only code that talks to Paystack. */
@Module({})
export class PaymentsModule {}
