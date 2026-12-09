import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Faq } from './entities/faq.entity';
import { LegalDocument } from './entities/legal-document.entity';

/** The app's `Faq` type. */
export interface FaqResponse {
  id: string;
  question: string;
  answer: string;
}

export interface LegalResponse {
  terms: string;
  privacy: string;
}

@Injectable()
export class ContentService {
  constructor(
    @InjectRepository(Faq) private readonly faqs: Repository<Faq>,
    @InjectRepository(LegalDocument)
    private readonly legalDocuments: Repository<LegalDocument>,
  ) {}

  async listFaqs(): Promise<FaqResponse[]> {
    const rows = await this.faqs.find({
      where: { isPublished: true },
      order: { sortOrder: 'ASC', createdAt: 'ASC' },
    });
    return rows.map(({ id, question, answer }) => ({ id, question, answer }));
  }

  async legal(): Promise<LegalResponse> {
    const rows = await this.legalDocuments.find();
    const body = (kind: LegalDocument['kind']) =>
      rows.find((row) => row.kind === kind)?.body ?? '';
    return { terms: body('TERMS'), privacy: body('PRIVACY') };
  }
}
