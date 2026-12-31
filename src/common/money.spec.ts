import { formatNaira } from './money';

describe('formatNaira', () => {
  it('groups thousands the Nigerian way', () => {
    expect(formatNaira(500)).toBe('₦500');
    expect(formatNaira(2000)).toBe('₦2,000');
    expect(formatNaira(1250000)).toBe('₦1,250,000');
  });
});
