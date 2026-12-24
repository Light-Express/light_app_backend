import { HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { User } from './entities/user.entity';
import type { UserChanges } from './users.types';

const isDuplicate = (error: unknown) =>
  error instanceof QueryFailedError &&
  (error.driverError as { code?: string }).code === '23505';

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  findById(id: string): Promise<User | null> {
    return this.users.findOneBy({ id });
  }

  /** For a signed-in user: a missing account means the token is no longer good. */
  async getById(id: string): Promise<User> {
    const user = await this.findById(id);
    if (!user) throw new UnauthorizedException('Please sign in again.');
    return user;
  }

  findByEmail(email: string, withPassword = false): Promise<User | null> {
    const query = this.users
      .createQueryBuilder('user')
      .where('user.email = :email', { email: email.trim().toLowerCase() });
    if (withPassword) query.addSelect('user.passwordHash');
    return query.getOne();
  }

  async passwordHashOf(id: string): Promise<string> {
    const user = await this.users.findOne({
      where: { id },
      select: { id: true, passwordHash: true },
    });
    if (!user) throw new UnauthorizedException('Please sign in again.');
    return user.passwordHash;
  }

  /** A customer by default; admin creates riders with `role` and a verified email. */
  async create(
    data: Pick<User, 'fullName' | 'email' | 'phone' | 'passwordHash'> &
      Partial<Pick<User, 'role' | 'emailVerifiedAt'>>,
  ): Promise<User> {
    try {
      return await this.users.save(this.users.create(data));
    } catch (error) {
      throw isDuplicate(error) ? this.emailTaken() : error;
    }
  }

  /** Fields left `undefined` are not touched (TypeORM skips them). */
  async update(id: string, changes: UserChanges): Promise<void> {
    const hasChanges = Object.values<unknown>(changes).some(
      (value) => value !== undefined,
    );
    if (hasChanges) await this.users.update(id, changes);
  }

  async changeEmail(id: string, email: string): Promise<void> {
    try {
      await this.users.update(id, { email, emailVerifiedAt: new Date() });
    } catch (error) {
      throw isDuplicate(error) ? this.emailTaken() : error;
    }
  }

  emailTaken(): AppException {
    return new AppException(
      HttpStatus.CONFLICT,
      ErrorCode.EMAIL_TAKEN,
      'Email already registered',
    );
  }
}
