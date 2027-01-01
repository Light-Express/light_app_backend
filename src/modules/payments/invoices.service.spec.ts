import { jest } from '@jest/globals';
import { InvoicesService } from './invoices.service';

function build(unbilled: { reference: string }[], fail: string[] = []) {
  const chain: Record<string, jest.Mock> = {};
  for (const name of ['leftJoin', 'where', 'andWhere', 'orderBy', 'limit'])
    chain[name] = jest.fn(() => chain);
  chain.getMany = jest.fn(async () => unbilled);
  const payments = {
    createQueryBuilder: jest.fn(() => chain),
    findOneBy: jest.fn(async ({ reference }: { reference: string }) =>
      fail.includes(reference) ? { reference, paidAt: null } : { reference },
    ),
  };
  const service = new InvoicesService(
    {} as never,
    payments as never,
    {} as never,
    {} as never,
    {} as never,
    {} as never,
    0 as never,
  );
  const issue = jest
    .spyOn(service, 'issueAndSend')
    .mockImplementation(async (reference) => {
      if (fail.includes(reference)) throw new Error('boom');
    });
  return { service, issue, chain };
}

describe('InvoicesService.issueMissing', () => {
  it('invoices every paid payment that has none, and keeps going after a failure', async () => {
    const { service, issue } = build(
      [{ reference: 'A' }, { reference: 'B' }, { reference: 'C' }],
      ['B'],
    );
    expect(await service.issueMissing()).toBe(2);
    expect(issue.mock.calls.map(([reference]) => reference)).toEqual([
      'A',
      'B',
      'C',
    ]);
  });

  it('only looks at payments paid 2 minutes to 6 hours ago', async () => {
    const { service, chain } = build([]);
    const now = new Date('2027-01-01T12:00:00Z');
    await service.issueMissing(now);
    const call = chain.andWhere!.mock.calls.find(([sql]) =>
      String(sql).includes('BETWEEN'),
    )!;
    const range = call[1] as { from: Date; until: Date };
    expect(range.from).toEqual(new Date('2027-01-01T06:00:00Z'));
    expect(range.until).toEqual(new Date('2027-01-01T11:58:00Z'));
  });
});
