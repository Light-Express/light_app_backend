import { pageWindow, toPage } from './page';

describe('pagination', () => {
  it('asks for one row more than the page size', () => {
    expect(pageWindow(3, 10)).toEqual({ skip: 20, take: 11 });
  });

  it('trims the extra row and reports that more exist', () => {
    expect(toPage([1, 2, 3], 1, 2)).toEqual({
      items: [1, 2],
      page: 1,
      hasMore: true,
    });
    expect(toPage([1, 2], 1, 2).hasMore).toBe(false);
  });
});
