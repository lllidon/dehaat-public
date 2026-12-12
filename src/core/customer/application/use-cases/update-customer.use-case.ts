import { Inject, Injectable } from '@nestjs/common';
import {
  CUSTOMER_REPOSITORY,
  CustomerRepository,
} from '../ports/customer.repository';
import { normalizeEmail, normalizeMobile, normalizeNationalId } from '../../domain/customer';
import { CustomerNotFoundError } from '../../domain/customer.errors';
import { CustomerStatus } from '../../domain/customer-status';

export interface UpdateCustomerInput {
  firstName?: string;
  lastName?: string;
  mobile?: string;
  nationalId?: string;
  email?: string | null;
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
      ...(changes.nationalId !== undefined && { nationalId: normalizeNationalId(changes.nationalId) }),
      ...(changes.email !== undefined && { email: normalizeEmail(changes.email) }),
      ...(changes.organization !== undefined && { organization: changes.organization.trim() }),
      ...(changes.provinceCode !== undefined && { provinceCode: changes.provinceCode.trim() }),
      ...(changes.zoneId !== undefined && { zoneId: changes.zoneId }),
      ...(changes.cityCode !== undefined && { cityCode: changes.cityCode.trim() }),
      ...(changes.province !== undefined && { province: changes.province.trim() }),
      ...(changes.city !== undefined && { city: changes.city.trim() }),
      ...(changes.address !== undefined && { address: changes.address.trim() }),
      ...(changes.postalCode !== undefined && { postalCode: changes.postalCode.trim() }),
      ...(changes.notes !== undefined && { notes: changes.notes.trim() }),
      ...(changes.latitude !== undefined && { latitude: changes.latitude }),
      ...(changes.longitude !== undefined && { longitude: changes.longitude }),
      updatedBy: input.actorId,
    });

    if (!updated || updated.status === CustomerStatus.ARCHIVED) {
      throw new CustomerNotFoundError();
    }
    return updated;
  }
}
