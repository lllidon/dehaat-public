import { Inject, Injectable } from '@nestjs/common';
import {
  CUSTOMER_REPOSITORY,
  CustomerListFilter,
  CustomerRepository,
} from '../ports/customer.repository';

@Injectable()
export class ListCustomersUseCase {
  constructor(
    @Inject(CUSTOMER_REPOSITORY)
    private readonly customers: CustomerRepository,
  ) {}

  execute(filter: CustomerListFilter) {
    return this.customers.list(filter);
  }
}
