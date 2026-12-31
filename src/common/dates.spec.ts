import { formatLagosDateTime } from './dates';

describe('formatLagosDateTime', () => {
  it('shows Lagos time (UTC+1) with AM/PM', () => {
    expect(formatLagosDateTime(new Date('2026-12-31T20:16:40Z'))).toBe(
      '31 Dec 2026, 9:16 PM',
    );
    expect(formatLagosDateTime(new Date('2026-01-05T08:05:00Z'))).toBe(
      '5 Jan 2026, 9:05 AM',
    );
  });

  it('moves to the next day past midnight in Lagos', () => {
    expect(formatLagosDateTime(new Date('2026-06-30T23:30:00Z'))).toBe(
      '1 Jul 2026, 12:30 AM',
    );
  });
});
