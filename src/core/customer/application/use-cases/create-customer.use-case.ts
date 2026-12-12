import { Inject, Injectable } from '@nestjs/common';
import {
  CUSTOMER_REPOSITORY,
  CustomerRepository,
} from '../ports/customer.repository';
import { normalizeEmail, normalizeMobile, normalizeNationalId } from '../../domain/customer';
import { CustomerStatus } from '../../domain/customer-status';

export interface CreateCustomerInput {
  firstName: string;
  lastName: string;
  mobile: string;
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
      ...(input.nationalId !== undefined && { nationalId: normalizeNationalId(input.nationalId) }),
      email: normalizeEmail(input.email),
      ...(input.organization !== undefined && { organization: input.organization.trim() }),
      ...(input.provinceCode !== undefined && { provinceCode: input.provinceCode.trim() }),
      ...(input.zoneId !== undefined && { zoneId: input.zoneId }),
      ...(input.cityCode !== undefined && { cityCode: input.cityCode.trim() }),
      ...(input.province !== undefined && { province: input.province.trim() }),
      ...(input.city !== undefined && { city: input.city.trim() }),
      ...(input.address !== undefined && { address: input.address.trim() }),
      ...(input.postalCode !== undefined && { postalCode: input.postalCode.trim() }),
      ...(input.notes !== undefined && { notes: input.notes.trim() }),
      ...(input.latitude !== undefined && { latitude: input.latitude }),
      ...(input.longitude !== undefined && { longitude: input.longitude }),
      status: CustomerStatus.ACTIVE,
      createdBy: input.actorId,
      updatedBy: input.actorId,
    });
  }
}
