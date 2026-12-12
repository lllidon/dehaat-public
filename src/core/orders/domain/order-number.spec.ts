import { formatDehaatOrderCode, getJalaliOrderPeriod } from './order-number';

describe('Dehaat Jalali order numbering', () => {
  it('uses the Tehran-local Jalali year and month', () => {
    const period = getJalaliOrderPeriod(new Date('2026-12-12T10:00:00.000Z'));
    expect(period.year).toBe(1405);
    expect(period.year2).toBe('05');
    expect(period.month).toBe('09');
  });

  it('formats the requested public order code', () => {
    expect(formatDehaatOrderCode('05', '09', 1)).toBe('D0509000001');
    expect(formatDehaatOrderCode('05', '09', 42)).toBe('D0509000042');
  });

  it('rejects invalid monthly sequences', () => {
    expect(() => formatDehaatOrderCode('05', '09', 0)).toThrow();
    expect(() => formatDehaatOrderCode('05', '09', 1000000)).toThrow();
  });
});
