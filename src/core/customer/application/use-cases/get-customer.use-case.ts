import { Inject, Injectable } from '@nestjs/common';
import {
  CUSTOMER_REPOSITORY,
  CustomerRepository,
} from '../ports/customer.repository';
import { CustomerNotFoundError } from '../../domain/customer.errors';
import { CustomerStatus } from '../../domain/customer-status';

@Injectable()
export class GetCustomerUseCase {
  constructor(
    @Inject(CUSTOMER_REPOSITORY)
    private readonly customers: CustomerRepository,
  ) {}

  async execute(id: string) {
    const customer = await this.customers.findById(id);
    if (!customer || customer.status === CustomerStatus.ARCHIVED) {
      throw new CustomerNotFoundError();
    }
    return customer;
  }
}
