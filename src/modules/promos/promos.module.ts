import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Promo } from './entities/promo.entity';
import { PromoRedemption } from './entities/promo-redemption.entity';
import { PromosController } from './promos.controller';
import { PromosService } from './promos.service';

/** Owns POST /promos/validate and the promo rules. Exports `PromosService` for orders. */
@Module({
  imports: [TypeOrmModule.forFeature([Promo, PromoRedemption])],
  controllers: [PromosController],
  providers: [PromosService],
  exports: [PromosService],
})
export class PromosModule {}
