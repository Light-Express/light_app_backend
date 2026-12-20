import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { OrdersModule } from '../orders/orders.module';
import { UsersModule } from '../users/users.module';
import { AccountController } from './account.controller';
import { AccountService } from './account.service';

/** Owns GET, PATCH and DELETE /me: profile, theme, password and email change, account deletion. */
@Module({
  imports: [AuthModule, UsersModule, OrdersModule],
  controllers: [AccountController],
  providers: [AccountService],
})
export class AccountModule {}
