import { normalizeMobile } from './customer';

describe('customer profile normalization', () => {
  it('normalizes Iranian mobile numbers written with Persian digits', () => {
    expect(normalizeMobile('۰۹۱۲ ۱۲۳ ۴۵۶۷')).toBe('+989121234567');
  });

  it('normalizes Iranian mobile numbers written with Arabic digits', () => {
    expect(normalizeMobile('٠٩١٢١٢٣٤٥٦٧')).toBe('+989121234567');
  });

  it('preserves a valid international mobile number', () => {
    expect(normalizeMobile('+447911123456')).toBe('+447911123456');
  });
});
