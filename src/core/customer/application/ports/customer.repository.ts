import { Customer } from '../../domain/customer';
import { CustomerStatus } from '../../domain/customer-status';

export const CUSTOMER_REPOSITORY = Symbol('CUSTOMER_REPOSITORY');

export interface CreateCustomerRecord {
  firstName: string;
  lastName: string;
  mobile: string;
  email: string | null;
  status: CustomerStatus;
  createdBy: string;
  updatedBy: string;
}

export interface UpdateCustomerRecord {
  firstName?: string;
  lastName?: string;
  mobile?: string;
  email?: string | null;
  status?: CustomerStatus;
  updatedBy: string;
}

export interface CustomerListFilter {
  page: number;
  limit: number;
  search?: string;
  status?: CustomerStatus;
}

export interface PaginatedCustomers {
  items: Customer[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface CustomerRepository {
  create(input: CreateCustomerRecord): Promise<Customer>;
  findById(id: string): Promise<Customer | null>;
  list(filter: CustomerListFilter): Promise<PaginatedCustomers>;
  update(id: string, input: UpdateCustomerRecord): Promise<Customer | null>;
  archive(id: string, actorId: string): Promise<Customer | null>;
}
