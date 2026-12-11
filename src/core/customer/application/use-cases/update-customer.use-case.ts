import { Inject, Injectable } from '@nestjs/common';
import {
  CUSTOMER_REPOSITORY,
  CustomerRepository,
} from '../ports/customer.repository';
import { normalizeEmail, normalizeMobile } from '../../domain/customer';
import { CustomerNotFoundError } from '../../domain/customer.errors';
import { CustomerStatus } from '../../domain/customer-status';

export interface UpdateCustomerInput {
  firstName?: string;
  lastName?: string;
  mobile?: string;
  email?: string | null;
}

@Injectable()
export class UpdateCustomerUseCase {
  constructor(
    @Inject(CUSTOMER_REPOSITORY)
    private readonly customers: CustomerRepository,
  ) {}

  async execute(input: {
    id: string;
    actorId: string;
    changes: UpdateCustomerInput;
  }) {
    const changes = input.changes;
    const updated = await this.customers.update(input.id, {
      ...(changes.firstName !== undefined && { firstName: changes.firstName.trim() }),
      ...(changes.lastName !== undefined && { lastName: changes.lastName.trim() }),
      ...(changes.mobile !== undefined && { mobile: normalizeMobile(changes.mobile) }),
      ...(changes.email !== undefined && { email: normalizeEmail(changes.email) }),
      updatedBy: input.actorId,
    });

    if (!updated || updated.status === CustomerStatus.ARCHIVED) {
      throw new CustomerNotFoundError();
    }
    return updated;
  }
}
