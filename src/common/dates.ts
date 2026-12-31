const LAGOS = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Lagos',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});

/** "31 Dec 2026, 9:16 PM" in Lagos time, however the server's clock is set. */
export function formatLagosDateTime(date: Date): string {
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    LAGOS.formatToParts(date).find((piece) => piece.type === type)?.value ?? '';
  return `${part('day')} ${part('month')} ${part('year')}, ${part('hour')}:${part('minute')} ${part('dayPeriod').toUpperCase()}`;
}
