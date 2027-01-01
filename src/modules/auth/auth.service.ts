import { HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import type { RequestUser } from '../../common/request-user';
import { SecurityService } from '../../common/security/security.service';
import type { OtpPurpose } from '../../domain';
import { EmailService } from '../email/email.service';
import { emailChangedEmail, welcomeEmail } from '../email/email.templates';
import type { User } from '../users/entities/user.entity';
import { toUserResponse } from '../users/user.response';
import { UsersService } from '../users/users.service';
import type {
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
  VerifyEmailDto,
} from './dto/auth.dto';
import { otpCooldown, otpLocked, OtpService } from './otp.service';
import type { AuthSession, IssuedSession, Tokens } from './auth.types';
import { SessionService } from './session.service';
import { TokenService } from './token.service';

/** Identical whether or not the account exists. */
const SENT = { message: 'If an account exists, we sent a code' };

@Injectable()
export class AuthService {
  /** Compared against when there is no account, so timing does not reveal that. */
  private decoyHash?: Promise<string>;

  constructor(
    private readonly users: UsersService,
    private readonly otp: OtpService,
    private readonly sessions: SessionService,
    private readonly tokens: TokenService,
    private readonly security: SecurityService,
    private readonly email: EmailService,
  ) {}

  async register(input: RegisterDto): Promise<{ email: string }> {
    const existing = await this.users.findByEmail(input.email);
    if (existing?.emailVerifiedAt) throw this.users.emailTaken();

    const profile = {
      fullName: input.fullName,
      phone: input.phone,
      passwordHash: await this.security.hash(input.password),
    };
    // An unverified sign-up may be repeated, but only together with a fresh code,
    // so that a code already in the inbox never confirms different details.
    if (existing) {
      await this.issueOrThrow(input.email, 'VERIFY', existing.id);
      await this.users.update(existing.id, profile);
    } else {
      const user = await this.users.create({ ...profile, email: input.email });
      await this.otp.issue(input.email, 'VERIFY', user.id);
    }
    return { email: input.email };
  }

  async verifyEmail(
    input: VerifyEmailDto,
    actor: RequestUser | undefined,
    device?: string,
  ): Promise<AuthSession> {
    if (input.purpose === 'CHANGE_EMAIL') {
      if (!actor) throw new UnauthorizedException('Please sign in again.');
      return this.confirmEmailChange(input.email, input.code, actor);
    }
    const userId = await this.otp.verify(input.email, 'VERIFY', input.code);
    await this.users.update(userId, { emailVerifiedAt: new Date() });
    const user = await this.users.getById(userId);
    await this.email.queue(
      user.email,
      welcomeEmail(user.fullName, this.email.supportEmail),
    );
    return this.startSession(user, device);
  }

  async resendOtp(
    email: string,
    purpose: OtpPurpose,
    actor?: RequestUser,
  ): Promise<{ message: string }> {
    if (purpose === 'CHANGE_EMAIL') {
      if (!actor) throw new UnauthorizedException('Please sign in again.');
      if (await this.otp.pending(email, purpose, actor.id)) {
        await this.otp.issue(email, purpose, actor.id);
      }
      return SENT;
    }
    await this.sendIfEligible(email, purpose);
    return SENT;
  }

  async login(input: LoginDto, device?: string): Promise<AuthSession> {
    const user = await this.users.findByEmail(input.email, true);
    this.decoyHash ??= this.security.hash(this.security.randomToken());
    const matches = await this.security.verify(
      input.password,
      user?.passwordHash ?? (await this.decoyHash),
    );
    if (!user || !matches) {
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        ErrorCode.INVALID_CREDENTIALS,
        'Incorrect email or password.',
      );
    }
    if (!user.emailVerifiedAt) {
      await this.otp.issue(user.email, 'VERIFY', user.id);
      throw new AppException(
        HttpStatus.FORBIDDEN,
        ErrorCode.EMAIL_NOT_VERIFIED,
        'Please verify your email to continue.',
      );
    }
    return this.startSession(user, device);
  }

  async requestLoginOtp(email: string): Promise<{ message: string }> {
    await this.sendIfEligible(email, 'LOGIN');
    return SENT;
  }

  async verifyLoginOtp(
    email: string,
    code: string,
    device?: string,
  ): Promise<AuthSession> {
    const userId = await this.otp.verify(email, 'LOGIN', code);
    return this.startSession(await this.users.getById(userId), device);
  }

  async forgotPassword(email: string): Promise<{ message: string }> {
    await this.sendIfEligible(email, 'RESET');
    return SENT;
  }

  async resetPassword(input: ResetPasswordDto): Promise<{ ok: true }> {
    const userId = await this.otp.verify(input.email, 'RESET', input.code);
    const user = await this.users.getById(userId);
    await this.users.update(userId, {
      passwordHash: await this.security.hash(input.newPassword),
      // Receiving the code proves the address belongs to them.
      emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
    });
    await this.sessions.revokeAll(userId);
    await this.otp.discard(input.email);
    return { ok: true };
  }

  async refresh(refreshToken: string): Promise<Tokens> {
    const session = await this.sessions.rotate(refreshToken);
    const user = session && (await this.users.findById(session.userId));
    if (!session || !user) {
      throw new AppException(
        HttpStatus.UNAUTHORIZED,
        ErrorCode.INVALID_REFRESH,
        'Please sign in again.',
      );
    }
    return this.tokensFor(user, session);
  }

  async logout(actor: RequestUser, scope: 'DEVICE' | 'ALL'): Promise<void> {
    if (scope === 'ALL') await this.sessions.revokeAll(actor.id);
    else await this.sessions.revoke(actor.sessionId, actor.id);
  }

  /** Sends a code to a new address. The change happens once it is verified. */
  async requestEmailChange(userId: string, newEmail: string) {
    const owner = await this.users.findByEmail(newEmail);
    if (owner && owner.id !== userId) throw this.users.emailTaken();
    if (owner) return { pendingEmail: newEmail };
    await this.issueOrThrow(newEmail, 'CHANGE_EMAIL', userId);
    return { pendingEmail: newEmail };
  }

  private async confirmEmailChange(
    newEmail: string,
    code: string,
    actor: RequestUser,
  ): Promise<AuthSession> {
    await this.otp.verify(newEmail, 'CHANGE_EMAIL', code, actor.id);
    const session = await this.sessions.reissue(actor.sessionId, actor.id);
    if (!session) throw new UnauthorizedException('Please sign in again.');
    const before = await this.users.getById(actor.id);
    await this.users.changeEmail(actor.id, newEmail);
    await this.email.queue(
      before.email,
      emailChangedEmail(newEmail, this.email.supportEmail),
    );
    const user = await this.users.getById(actor.id);
    return this.sessionResponse(user, session);
  }

  private async sendIfEligible(
    email: string,
    purpose: Exclude<OtpPurpose, 'CHANGE_EMAIL'>,
  ): Promise<void> {
    const user = await this.users.findByEmail(email);
    const eligible =
      user &&
      (purpose === 'RESET' ||
        (purpose === 'LOGIN' ? !!user.emailVerifiedAt : !user.emailVerifiedAt));
    // Cooldowns and locks are not reported here: that would reveal which accounts exist.
    await this.otp.issue(email, purpose, eligible ? user.id : null);
  }

  private async issueOrThrow(email: string, purpose: OtpPurpose, id: string) {
    const result = await this.otp.issue(email, purpose, id);
    if (result.status === 'locked') throw otpLocked(result.retryAfterSeconds);
    if (result.status === 'cooldown') {
      throw otpCooldown(result.retryAfterSeconds);
    }
  }

  private async startSession(
    user: User,
    device?: string,
  ): Promise<AuthSession> {
    const session = await this.sessions.create(user.id, device);
    return this.sessionResponse(user, session);
  }

  private async sessionResponse(
    user: User,
    session: IssuedSession,
  ): Promise<AuthSession> {
    const { accessToken, refreshToken } = await this.tokensFor(user, session);
    return { accessToken, refreshToken, user: toUserResponse(user) };
  }

  private async tokensFor(user: User, session: IssuedSession): Promise<Tokens> {
    return {
      accessToken: await this.tokens.signAccessToken({
        id: user.id,
        role: user.role,
        sessionId: session.sessionId,
      }),
      refreshToken: session.refreshToken,
    };
  }
}
