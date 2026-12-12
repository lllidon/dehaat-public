import { CustomerStatus } from './customer-status';
import { InvalidCustomerDataError } from './customer.errors';

export interface Customer {
  id: string;
  firstName: string;
  lastName: string;
  mobile: string;
  nationalId?: string;
  email: string | null;
  organization?: string;
  provinceCode?: string;
  zoneId?: string | null;
  cityCode?: string;
  province?: string;
  city?: string;
  address?: string;
  postalCode?: string;
  notes?: string;
  latitude?: number;
  longitude?: number;
  status: CustomerStatus;
  createdAt: Date;
  updatedAt: Date;
}

export function normalizeMobile(value: string): string {
  if (typeof value !== 'string') throw new InvalidCustomerDataError('Mobile number is required.');
  const asciiDigits = value.trim()
    .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
  if (!/^\+?[\d\s().-]+$/.test(asciiDigits)) throw new InvalidCustomerDataError('Mobile number is not valid.');
  const compact = asciiDigits.replace(/[\s().-]/g, '').replace(/^00/, '+');
  const mobile = /^09\d{9}$/.test(compact) ? '+98' + compact.slice(1) : compact.startsWith('+') ? compact : '+' + compact;
  if (!/^\+?[1-9]\d{7,14}$/.test(mobile)) {
    throw new InvalidCustomerDataError('Mobile number is not valid.');
  }
  return mobile;
}

export function normalizeEmail(value?: string | null): string | null {
  if (value === undefined || value === null || value.trim() === '') {
    return null;
  }
  return value.trim().toLowerCase();
}

export function normalizeNationalId(value?: string | null): string | undefined {
  if (value === undefined || value === null || value.trim() === '') return undefined;
  const digits = value.trim()
    .replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٠-٩]/g, (digit) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
  if (!/^\d{10}$/.test(digits)) {
    throw new InvalidCustomerDataError('National ID must contain exactly 10 digits.');
  }
  if (/^(\d)\1{9}$/.test(digits)) {
    throw new InvalidCustomerDataError('National ID is not valid.');
  }
  const sum = digits.slice(0, 9).split('').reduce((total, digit, index) => total + Number(digit) * (10 - index), 0);
  const remainder = sum % 11;
  const expected = remainder < 2 ? remainder : 11 - remainder;
  if (expected !== Number(digits[9])) {
    throw new InvalidCustomerDataError('National ID checksum is not valid.');
  }
  return digits;
}
