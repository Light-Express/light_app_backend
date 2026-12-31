import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { Repository } from 'typeorm';
import { AppException } from '../../common/errors/app.exception';
import { ErrorCode } from '../../common/errors/error-codes';
import { EncryptionService } from '../../common/security/encryption.service';
import { SavedCard } from './entities/saved-card.entity';
import { cardBrand } from './payments.rules';
import type { SavedCardResponse } from './payments.types';
import type { CardAuthorization } from './paystack/paystack.port';
import { PaystackClient } from './paystack/paystack.port';

const toResponse = (card: SavedCard): SavedCardResponse => ({
  id: card.id,
  last4: card.last4,
  brand: card.brand,
  expMonth: card.expMonth,
  expYear: card.expYear,
});

/** Saved cards. Every query is scoped by user; another user's card looks like a missing one. */
@Injectable()
export class CardsService {
  private readonly logger = new Logger(CardsService.name);

  constructor(
    @InjectRepository(SavedCard) private readonly cards: Repository<SavedCard>,
    private readonly paystack: PaystackClient,
    private readonly encryption: EncryptionService,
  ) {}

  /** GET /me/cards, oldest first. */
  async list(userId: string): Promise<SavedCardResponse[]> {
    const rows = await this.cards.find({
      where: { userId },
      order: { createdAt: 'ASC', id: 'ASC' },
    });
    return rows.map((card) => toResponse(card));
  }

  /** The user's card, or `null`. */
  async findOptional(
    userId: string,
    cardId: string,
  ): Promise<SavedCard | null> {
    if (!isUUID(cardId)) return null;
    return this.cards.findOneBy({ id: cardId, userId });
  }

  /** The user's card, or 404. */
  async findOwned(userId: string, cardId: string): Promise<SavedCard> {
    const card = await this.findOptional(userId, cardId);
    if (!card) {
      throw new AppException(
        HttpStatus.NOT_FOUND,
        ErrorCode.NOT_FOUND,
        'That card is no longer saved. Choose another way to pay.',
      );
    }
    return card;
  }

  authorizationCode(card: SavedCard): string {
    return this.encryption.decrypt(card.authorizationCodeEnc);
  }

  /** Saves a card after a paid checkout. The same card (same signature) is kept once, updated. */
  async save(userId: string, authorization: CardAuthorization): Promise<void> {
    if (!authorization.reusable) return;
    const existing = await this.cards.findOneBy({
      userId,
      signature: authorization.signature,
    });
    const card =
      existing ??
      this.cards.create({ userId, signature: authorization.signature });
    card.authorizationCodeEnc = this.encryption.encrypt(
      authorization.authorizationCode,
    );
    card.last4 = authorization.last4;
    card.brand = cardBrand(authorization.brand);
    card.expMonth = authorization.expMonth;
    card.expYear = authorization.expYear;
    await this.cards.save(card);
  }

  /** DELETE /me/cards/:id. Deleting twice is fine. Paystack is told to stop the card too. */
  async remove(userId: string, cardId: string): Promise<void> {
    if (!isUUID(cardId)) return;
    const card = await this.cards.findOneBy({ id: cardId, userId });
    if (!card) return;
    const code = this.authorizationCode(card);
    await this.cards.delete({ id: card.id });
    try {
      await this.paystack.deactivateAuthorization(code);
    } catch (error) {
      // The card is gone from our side either way; it can no longer be charged by us.
      this.logger.warn(
        `Could not deactivate card ${card.id} at Paystack: ${(error as Error).message}`,
      );
    }
  }
}
