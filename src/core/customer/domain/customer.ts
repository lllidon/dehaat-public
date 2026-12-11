import { CustomerStatus } from './customer-status';
import { InvalidCustomerDataError } from './customer.errors';

export interface Customer {
  id: string;
  firstName: string;
  lastName: string;
  mobile: string;
  email: string | null;
  organization?: string;
  provinceCode?: string;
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
