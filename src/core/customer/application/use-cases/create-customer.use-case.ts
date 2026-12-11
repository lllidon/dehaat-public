import { Inject, Injectable } from '@nestjs/common';
import {
  CUSTOMER_REPOSITORY,
  CustomerRepository,
} from '../ports/customer.repository';
import { normalizeEmail, normalizeMobile } from '../../domain/customer';
import { CustomerStatus } from '../../domain/customer-status';

export interface CreateCustomerInput {
  firstName: string;
  lastName: string;
  mobile: string;
  email?: string | null;
  actorId: string;
}

@Injectable()
export class CreateCustomerUseCase {
  constructor(
    @Inject(CUSTOMER_REPOSITORY)
    private readonly customers: CustomerRepository,
  ) {}

  execute(input: CreateCustomerInput) {
    return this.customers.create({
      firstName: input.firstName.trim(),
      lastName: input.lastName.trim(),
      mobile: normalizeMobile(input.mobile),
      email: normalizeEmail(input.email),
      status: CustomerStatus.ACTIVE,
      createdBy: input.actorId,
      updatedBy: input.actorId,
    });
  }
}
