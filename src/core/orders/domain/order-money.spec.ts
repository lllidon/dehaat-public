import { multiplyMinorByQuantityMilli, sumMinorAmounts } from './order-money';

describe('Order money calculations', () => {
  it('calculates thousandth quantities using integer arithmetic', () => {
    expect(multiplyMinorByQuantityMilli(1200, 1250)).toBe(1500);
    expect(multiplyMinorByQuantityMilli(100, 5)).toBe(1);
  });

  it('sums only safe integer minor amounts', () => {
    expect(sumMinorAmounts([100, 200, 300])).toBe(600);
    expect(() => sumMinorAmounts([1, -1])).toThrow();
  });

  it('rejects unsafe calculated amounts', () => {
    expect(() => multiplyMinorByQuantityMilli(Number.MAX_SAFE_INTEGER, 100000)).toThrow();
  });
});
