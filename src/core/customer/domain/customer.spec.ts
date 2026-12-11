import { normalizeEmail, normalizeMobile } from './customer';
import { InvalidCustomerDataError } from './customer.errors';

describe('customer value normalization', () => {
  it('normalizes mobile number separators without changing the number', () => {
    expect(normalizeMobile('+98 (912) 123-4567')).toBe('+989121234567');
  });

  it('rejects mobile numbers outside the supported length', () => {
    expect(() => normalizeMobile('12345')).toThrow(InvalidCustomerDataError);
  });

  it('normalizes email casing and whitespace', () => {
    expect(normalizeEmail('  Sara@Example.COM ')).toBe('sara@example.com');
  });

  it('returns null for an empty optional email', () => {
    expect(normalizeEmail('  ')).toBeNull();
  });
});
