import { CustomerStatus } from './customer-status';
import { InvalidCustomerDataError } from './customer.errors';

export interface Customer {
  id: string;
  firstName: string;
  lastName: string;
  mobile: string;
  email: string | null;
  status: CustomerStatus;
  createdAt: Date;
  updatedAt: Date;
}

export function normalizeMobile(value: string): string {
  const mobile = value.replace(/[^\d+]/g, '');
  if (!/^\+?\d{8,15}$/.test(mobile)) {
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
