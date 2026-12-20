import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PricingSettings } from './entities/pricing-settings.entity';
import { PricingController } from './pricing.controller';
import { PricingService } from './pricing.service';

/**
 * Owns GET /pricing/config and the pricing rules. Subscribers' plan rates arrive through the
 * optional `LIVE_PLAN_PROVIDER` token (see `common/ports/live-plan.port.ts`), so this module never imports
 * subscriptions.
 */
@Module({
  imports: [TypeOrmModule.forFeature([PricingSettings])],
  controllers: [PricingController],
  providers: [PricingService],
  exports: [PricingService],
})
export class PricingModule {}
