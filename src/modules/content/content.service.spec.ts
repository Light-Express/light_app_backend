import { jest } from '@jest/globals';
import type { Repository } from 'typeorm';
import { ContentService } from './content.service';
import type { Faq } from './entities/faq.entity';
import type { LegalDocument } from './entities/legal-document.entity';

const build = (faqs: Partial<Faq>[], legal: Partial<LegalDocument>[]) => {
  const findFaqs = jest.fn((_options?: unknown) => Promise.resolve(faqs));
  const service = new ContentService(
    { find: findFaqs } as unknown as Repository<Faq>,
    {
      find: () => Promise.resolve(legal),
    } as unknown as Repository<LegalDocument>,
  );
  return { service, findFaqs };
};

describe('ContentService', () => {
  it('returns only the app-facing FAQ fields, published and in order', async () => {
    const { service, findFaqs } = build(
      [
        {
          id: 'a',
          question: 'Q?',
          answer: 'A.',
          sortOrder: 1,
          isPublished: true,
        },
      ],
      [],
    );
    expect(await service.listFaqs()).toEqual([
      { id: 'a', question: 'Q?', answer: 'A.' },
    ]);
    expect(findFaqs).toHaveBeenCalledWith({
      where: { isPublished: true },
      order: { sortOrder: 'ASC', createdAt: 'ASC' },
    });
  });

  it('maps legal documents by kind and tolerates a missing one', async () => {
    const { service } = build([], [{ kind: 'TERMS', body: '# Terms' }]);
    expect(await service.legal()).toEqual({ terms: '# Terms', privacy: '' });
  });
});
