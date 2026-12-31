import { HttpStatus, Injectable } from '@nestjs/common';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import type { RequestUser } from '../../common/request-user';
import { SecurityService } from '../../common/security/security.service';
import { AuthService } from '../auth/auth.service';
import { OrdersService } from '../orders/orders.service';
import { SessionService } from '../auth/session.service';
import { toUserResponse } from '../users/user.response';
import { UsersService } from '../users/users.service';
import type { UserChanges } from '../users/users.types';
import type { DeleteMeDto, UpdateMeDto } from './dto/account.dto';

export const DELETION_GRACE_DAYS = 30;

@Injectable()
export class AccountService {
  constructor(
    private readonly users: UsersService,
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
    private readonly security: SecurityService,
    private readonly orders: OrdersService,
  ) {}

  async me(userId: string) {
    return toUserResponse(await this.users.getById(userId));
  }

  /** One PATCH route, several actions: the app sends one kind of change at a time. */
  async update(actor: RequestUser, changes: UpdateMeDto) {
    if (changes.newEmail !== undefined) {
      return this.auth.requestEmailChange(actor.id, changes.newEmail);
    }
    if (changes.newPassword !== undefined) {
      await this.assertPassword(
        actor.id,
        changes.currentPassword ?? '',
        'Your current password is incorrect.',
      );
      await this.users.update(actor.id, {
        passwordHash: await this.security.hash(changes.newPassword),
      });
      await this.sessions.revokeAll(actor.id, actor.sessionId);
      return { ok: true };
    }
    const { fullName, phone, themePref, cancelDeletion } = changes;
    const profile: UserChanges = { fullName, phone, themePref };
    if (cancelDeletion) {
      profile.deletionScheduledFor = null;
      profile.deletionReason = null;
    }
    await this.users.update(actor.id, profile);
    return this.me(actor.id);
  }

  /**
   * Starts the grace period (LE-ACC-007). Refused while a booked delivery has not finished.
   * TODO(jobs): erase or anonymise accounts once the date passes.
   */
  async scheduleDeletion(userId: string, input: DeleteMeDto) {
    await this.assertPassword(
      userId,
      input.password,
      'Your password is incorrect.',
    );
    if (await this.orders.hasOrderInProgress(userId)) {
      throw new AppException(
        HttpStatus.CONFLICT,
        ErrorCode.ACTIVE_ORDER,
        'You have a delivery in progress. Delete your account once it is finished.',
      );
    }
    await this.users.update(userId, {
      deletionScheduledFor: new Date(
        Date.now() + DELETION_GRACE_DAYS * 86_400_000,
      ),
      deletionReason: input.reason,
    });
    return this.me(userId);
  }

  private async assertPassword(
    userId: string,
    password: string,
    message: string,
  ) {
    const hash = await this.users.passwordHashOf(userId);
    if (!(await this.security.verify(password, hash))) {
      throw new AppException(
        HttpStatus.BAD_REQUEST,
        ErrorCode.WRONG_PASSWORD,
        message,
      );
    }
  }
}
