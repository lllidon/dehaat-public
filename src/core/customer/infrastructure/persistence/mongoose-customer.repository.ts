import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { HydratedDocument, Model } from 'mongoose';
import { Customer } from '../../domain/customer';
import { CustomerAlreadyExistsError } from '../../domain/customer.errors';
import { CustomerStatus } from '../../domain/customer-status';
import {
  CreateCustomerRecord,
  CustomerListFilter,
  CustomerRepository,
  PaginatedCustomers,
  UpdateCustomerRecord,
} from '../../application/ports/customer.repository';
import { CustomerRecord } from './customer.schema';

@Injectable()
export class MongooseCustomerRepository implements CustomerRepository {
  constructor(
    @InjectModel(CustomerRecord.name)
    private readonly model: Model<CustomerRecord>,
  ) {}

  async create(input: CreateCustomerRecord): Promise<Customer> {
    try {
      const document = await this.model.create(input);
      return this.toDomain(document);
    } catch (error) {
      this.throwIfDuplicateMobile(error);
      throw error;
    }
  }

  async findById(id: string): Promise<Customer | null> {
    const document = await this.model.findById(id).exec();
    return document ? this.toDomain(document) : null;
  }

  async list(filter: CustomerListFilter): Promise<PaginatedCustomers> {
    const query: Record<string, any> = {};

    if (filter.status) {
      query.status = filter.status;
    } else {
      query.status = { $ne: CustomerStatus.ARCHIVED };
    }

    if (filter.zoneId) query.zoneId = filter.zoneId;
    else if (filter.zoneIds) query.zoneId = { $in: filter.zoneIds };
    if (filter.customerIds) query._id = { $in: filter.customerIds };

    if (filter.search?.trim()) {
      const escapedSearch = filter.search.trim().replace(/[.*+?^$()|[\]\\]/g, '\\$&');
      const searchExpression = new RegExp(escapedSearch, 'i');
      query.$or = [
        { firstName: searchExpression },
        { lastName: searchExpression },
        { mobile: searchExpression },
        { nationalId: searchExpression },
        { email: searchExpression },
        { organization: searchExpression },
        { province: searchExpression },
        { city: searchExpression },
      ];
    }

    const skip = (filter.page - 1) * filter.limit;
    const [documents, total] = await Promise.all([
      this.model
        .find(query)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(filter.limit)
        .exec(),
      this.model.countDocuments(query).exec(),
    ]);

    return {
      items: documents.map((document) => this.toDomain(document)),
      page: filter.page,
      limit: filter.limit,
      total,
      totalPages: Math.ceil(total / filter.limit),
    };
  }

  async update(id: string, input: UpdateCustomerRecord): Promise<Customer | null> {
    try {
      const document = await this.model
        .findOneAndUpdate(
          { _id: id, status: { $ne: CustomerStatus.ARCHIVED } },
          { $set: input },
          { returnDocument: 'after', runValidators: true },
        )
        .exec();

      return document ? this.toDomain(document) : null;
    } catch (error) {
      this.throwIfDuplicateMobile(error);
      throw error;
    }
  }

  async archive(id: string, actorId: string): Promise<Customer | null> {
    const document = await this.model
      .findOneAndUpdate(
        { _id: id, status: { $ne: CustomerStatus.ARCHIVED } },
        {
          $set: {
            status: CustomerStatus.ARCHIVED,
            archivedAt: new Date(),
            updatedBy: actorId,
          },
        },
        { returnDocument: 'after', runValidators: true },
      )
      .exec();

    return document ? this.toDomain(document) : null;
  }

  private toDomain(document: HydratedDocument<CustomerRecord>): Customer {
    return {
      id: document._id.toString(),
      firstName: document.firstName,
      lastName: document.lastName,
      mobile: document.mobile,
      ...(document.nationalId !== undefined && { nationalId: document.nationalId }),
      email: document.email ?? null,
      ...(document.organization !== undefined && { organization: document.organization }),
      ...(document.provinceCode !== undefined && { provinceCode: document.provinceCode }),
      ...(document.zoneId && { zoneId: document.zoneId.toString() }),
      ...(document.cityCode !== undefined && { cityCode: document.cityCode }),
      ...(document.province !== undefined && { province: document.province }),
      ...(document.city !== undefined && { city: document.city }),
      ...(document.address !== undefined && { address: document.address }),
      ...(document.postalCode !== undefined && { postalCode: document.postalCode }),
      ...(document.notes !== undefined && { notes: document.notes }),
      ...(document.latitude !== undefined && { latitude: document.latitude }),
      ...(document.longitude !== undefined && { longitude: document.longitude }),
      status: document.status,
      createdAt: document.createdAt,
      updatedAt: document.updatedAt,
    };
  }

  private throwIfDuplicateMobile(error: unknown): void {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: number }).code === 11000
    ) {
      throw new CustomerAlreadyExistsError();
    }
  }
}

