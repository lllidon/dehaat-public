import { Inject, Injectable } from '@nestjs/common';
import {
  CUSTOMER_REPOSITORY,
  CustomerRepository,
} from '../ports/customer.repository';
import { CustomerNotFoundError } from '../../domain/customer.errors';

@Injectable()
export class ArchiveCustomerUseCase {
  constructor(
    @Inject(CUSTOMER_REPOSITORY)
    private readonly customers: CustomerRepository,
  ) {}

  async execute(input: { id: string; actorId: string }) {
    const archived = await this.customers.archive(input.id, input.actorId);
    if (!archived) {
      throw new CustomerNotFoundError();
    }
    return archived;
  }
}
