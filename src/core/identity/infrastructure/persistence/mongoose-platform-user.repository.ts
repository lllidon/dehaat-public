import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { HydratedDocument, Model } from 'mongoose';
import { CreatePlatformUserInput, PlatformUser } from '../../domain/platform-user';
import { PlatformUserRepository } from '../../application/ports/platform-user.repository';
import { PlatformUserRecord } from './platform-user.schema';

@Injectable()
export class MongoosePlatformUserRepository implements PlatformUserRepository {
  constructor(
    @InjectModel(PlatformUserRecord.name)
    private readonly model: Model<PlatformUserRecord>,
  ) {}

  async findByEmail(email: string): Promise<PlatformUser | null> {
    const document = await this.model
      .findOne(email.includes('@') ? { email: email.trim().toLowerCase() } : { username: email.trim().toLowerCase() })
      .select('+passwordHash')
      .exec();

    return document ? this.toDomain(document) : null;
  }

  async count(): Promise<number> { return this.model.countDocuments().exec(); }

  async create(input: CreatePlatformUserInput): Promise<PlatformUser> {
    const document = await this.model.create(input);
    return this.toDomain(document);
  }

  private toDomain(document: HydratedDocument<PlatformUserRecord>): PlatformUser {
    return {
      id: document._id.toString(),
      email: document.email,
      ...(document.firstName !== undefined && { firstName: document.firstName }),
      ...(document.lastName !== undefined && { lastName: document.lastName }),
      ...(document.phone !== undefined && { phone: document.phone }),
      ...(document.username !== undefined && { username: document.username }),
      emailVerifiedAt: document.emailVerifiedAt ?? null,
      phoneVerifiedAt: document.phoneVerifiedAt ?? null,
      lastLoginAt: document.lastLoginAt ?? null,
      passwordChangedAt: document.passwordChangedAt ?? null,
      passwordHash: document.passwordHash,
      roles: document.roles,
      access: document.access ?? [],
      profile: document.profile ?? {},
      isActive: document.isActive,
      createdAt: document.createdAt,
    };
  }
}
