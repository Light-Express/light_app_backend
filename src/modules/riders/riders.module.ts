import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { RIDER_DIRECTORY } from '../../common/ports/rider-directory.port';
import { AppConfigModule } from '../app-config/app-config.module';
import { OrdersModule } from '../orders/orders.module';
import { UsersModule } from '../users/users.module';
import { AdminOrdersController } from './admin-orders.controller';
import { AdminRidersController } from './admin-riders.controller';
import { AssignmentStrategy } from './dispatch/assignment.port';
import { DispatchService } from './dispatch/dispatch.service';
import { NearestRiderStrategy } from './dispatch/nearest-rider.adapter';
import { OrderOffer } from './entities/order-offer.entity';
import { Rider } from './entities/rider.entity';
import { RidersController } from './riders.controller';
import { RidersJobs } from './riders.jobs';
import { RidersService } from './riders.service';
import { DevController } from './simulator/dev.controller';
import {
  SIMULATION_TICK_MS,
  SimulatorService,
} from './simulator/simulator.service';

/**
 * Riders and dispatch: profiles, online status and location, offers (nearest first, Express
 * first), the 10-minute UNASSIGNED rule, and the provisional Light Rider and Light Admin routes.
 * Status changes go through orders (`DeliveryService`, `OrderLifecycleService`).
 *
 * Global so the `RIDER_DIRECTORY` port reaches orders without orders importing this module.
 */
@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([Rider, OrderOffer]),
    AppConfigModule,
    UsersModule,
    OrdersModule,
  ],
  controllers: [
    RidersController,
    AdminOrdersController,
    AdminRidersController,
    DevController,
  ],
  providers: [
    RidersService,
    DispatchService,
    { provide: AssignmentStrategy, useClass: NearestRiderStrategy },
    RidersJobs,
    SimulatorService,
    { provide: SIMULATION_TICK_MS, useValue: 1500 },
    { provide: RIDER_DIRECTORY, useExisting: RidersService },
  ],
  exports: [RIDER_DIRECTORY],
})
export class RidersModule {}
