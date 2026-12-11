import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { FilterQuery, HydratedDocument, Model } from 'mongoose';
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
    const query: FilterQuery<CustomerRecord> = {};

    if (filter.status) {
      query.status = filter.status;
    } else {
      query.status = { $ne: CustomerStatus.ARCHIVED };
    }

    if (filter.search?.trim()) {
      const escapedSearch = filter.search.trim().replace(/[.*+?^$()|[\]\\]/g, '\\$&');
      const searchExpression = new RegExp(escapedSearch, 'i');
      query.$or = [
        { firstName: searchExpression },
        { lastName: searchExpression },
        { mobile: searchExpression },
        { email: searchExpression },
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
          { new: true, runValidators: true },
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
        { new: true, runValidators: true },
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
      email: document.email ?? null,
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
