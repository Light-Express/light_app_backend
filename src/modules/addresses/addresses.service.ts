import { HttpStatus, Injectable, UnauthorizedException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { Repository } from 'typeorm';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { User } from '../users/entities/user.entity';
import type { SavedAddressResponse } from './addresses.types';
import type { CreateAddressDto, UpdateAddressDto } from './dto/address.dto';
import { toSavedAddressResponse } from './dto/address.response';
import { Address } from './entities/address.entity';

export const MAX_ADDRESSES_PER_USER = 20;

/** Empty text is stored as `null`, so the field is left out of responses. */
const blankToNull = (value: string | null | undefined) => value?.trim() || null;

/**
 * Every query is scoped by user. Another user's address looks exactly like a missing one,
 * so its existence never leaks.
 */
@Injectable()
export class AddressesService {
  constructor(
    @InjectRepository(Address)
    private readonly addresses: Repository<Address>,
  ) {}

  /** Oldest first, as the app lists them. */
  async list(userId: string): Promise<SavedAddressResponse[]> {
    const rows = await this.addresses.find({
      where: { userId },
      order: { createdAt: 'ASC', id: 'ASC' },
    });
    return rows.map((row) => toSavedAddressResponse(row));
  }

  async create(
    userId: string,
    input: CreateAddressDto,
  ): Promise<SavedAddressResponse> {
    const saved = await this.addresses.manager.transaction(async (manager) => {
      // Locking the user row makes one user's creates take turns, so the cap always holds.
      const user = await manager.getRepository(User).findOne({
        where: { id: userId },
        select: { id: true },
        lock: { mode: 'pessimistic_write' },
      });
      if (!user) throw new UnauthorizedException('Please sign in again.');

      const repo = manager.getRepository(Address);
      if ((await repo.countBy({ userId })) >= MAX_ADDRESSES_PER_USER) {
        throw new AppException(
          HttpStatus.CONFLICT,
          ErrorCode.TOO_MANY_ADDRESSES,
          `You can save up to ${MAX_ADDRESSES_PER_USER} addresses. Delete one to add another.`,
        );
      }

      const address = repo.create({
        userId,
        label: input.label,
        customLabel: null,
        notes: blankToNull(input.notes),
        address: input.address,
        lat: input.lat,
        lng: input.lng,
        placeId: blankToNull(input.placeId),
      });
      if (input.label === 'Other') {
        address.customLabel = blankToNull(input.customLabel);
      }
      return repo.save(address);
    });
    return toSavedAddressResponse(saved);
  }

  async update(
    userId: string,
    id: string,
    input: UpdateAddressDto,
  ): Promise<SavedAddressResponse> {
    const address = await this.findOwned(userId, id);

    if (input.label !== undefined) address.label = input.label;
    if (input.customLabel !== undefined) {
      address.customLabel = blankToNull(input.customLabel);
    }
    if (address.label !== 'Other') address.customLabel = null;
    if (input.notes !== undefined) address.notes = blankToNull(input.notes);

    // Validation guarantees address, lat and lng arrive together.
    if (
      input.address !== undefined &&
      input.lat !== undefined &&
      input.lng !== undefined
    ) {
      address.address = input.address;
      address.lat = input.lat;
      address.lng = input.lng;
      // The old place id belongs to the old location, so it goes even when no new one is sent.
      address.placeId = blankToNull(input.placeId);
    } else if (input.placeId !== undefined) {
      address.placeId = blankToNull(input.placeId);
    }

    return toSavedAddressResponse(await this.addresses.save(address));
  }

  /** Idempotent: deleting a missing (or someone else's) address also succeeds. */
  async remove(userId: string, id: string): Promise<void> {
    if (!isUUID(id)) return;
    await this.addresses.delete({ id, userId });
  }

  private async findOwned(userId: string, id: string): Promise<Address> {
    if (isUUID(id)) {
      const address = await this.addresses.findOneBy({ id, userId });
      if (address) return address;
    }
    throw new AppException(
      HttpStatus.NOT_FOUND,
      ErrorCode.NOT_FOUND,
      'Address not found.',
    );
  }
}
