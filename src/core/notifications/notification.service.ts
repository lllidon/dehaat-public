import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ApiProperty } from '@nestjs/swagger';
import { InjectModel } from '@nestjs/mongoose';
import { IsBoolean } from 'class-validator';
import { Model } from 'mongoose';
import { ownedProducerOrganizationIds } from '../identity/application/producer-owner-scope';

export class NotificationPreferencesDto {
  @ApiProperty({ type: Boolean })
  @IsBoolean() sms!: unknown;
  @ApiProperty({ type: Boolean })
  @IsBoolean() push!: unknown;
  @ApiProperty({ type: Boolean })
  @IsBoolean() social!: unknown;
}

export interface NotificationEvent {
  key: string;
  audience: string;
  kind: string;
  target: string;
  reference: string;
  summary?: string;
  occurredAt: Date;
}

@Injectable()
export class NotificationService {
  constructor(
    @InjectModel('Notification') private readonly notifications: Model<any>,
    @InjectModel('NotificationPreference') private readonly preferences: Model<any>,
  ) {}

  async publish(event: NotificationEvent) {
    const { key, ...fields } = event;
    const _id = key + ':' + event.audience;
    try {
      await this.notifications.updateOne({ _id }, { $setOnInsert: { ...fields, readBy: [], createdAt: new Date(), updatedAt: new Date() } }, { upsert: true, timestamps: false })
        .exec();
    } catch (error: any) {
      // Another replica may win the same deterministic insert.
      if (error?.code !== 11000) throw error;
    }
  }

  async websiteAudiences(member: {id:string;customerId?:string|null}) {
    const organizations = await ownedProducerOrganizationIds(this.notifications.db, member.id);
    return [...(member.customerId ? ['customer:' + member.customerId.toLowerCase()] : []), ...organizations.map(id => 'org:' + id.toLowerCase())];
  }

  async list(audienceInput: string | string[], reader: string, pageInput?: string, onlyUnread = false) {
    const audience = typeof audienceInput === 'string' ? audienceInput : { $in: audienceInput };
    const page = Math.min(100000, Math.max(1, Math.floor(Number(pageInput) || 1)));
    const limit = 20;
    const unread = { audience, readBy: { $ne: reader } };
    const filter = onlyUnread ? unread : { audience };
    const [rows, total, unreadCount] = await Promise.all([
      this.notifications.find(filter).sort({ occurredAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean().exec(),
      this.notifications.countDocuments(filter).exec(),
      this.notifications.countDocuments(unread).exec(),
    ]);
    return {
      items: rows.map(row => ({
        id: row._id, audience: row.audience, kind: row.kind, target: row.target, reference: row.reference,
        occurredAt: row.occurredAt, summary: row.summary, read: (row.readBy ?? []).includes(reader),
      })),
      page, limit, total, unreadCount,
    };
  }

  async markRead(audienceInput: string | string[], reader: string, id: string) {
    const audience = typeof audienceInput === 'string' ? audienceInput : { $in: audienceInput };
    if (!id || id.length > 250) throw new BadRequestException('Invalid notification ID.');
    const result = await this.notifications.updateOne({ _id: id, audience }, { $addToSet: { readBy: reader } }).exec();
    if (!result.matchedCount) throw new NotFoundException('Notification not found.');
    return { success: true };
  }

  async markAllRead(audienceInput: string | string[], reader: string) {
    const audience = typeof audienceInput === 'string' ? audienceInput : { $in: audienceInput };
    await this.notifications.updateMany({ audience, readBy: { $ne: reader } }, { $addToSet: { readBy: reader } }).exec();
    return { success: true };
  }

  async getPreferences(audience: string, reader: string) {
    const row = await this.preferences.findById(audience + ':' + reader).lean().exec();
    return { sms: Boolean(row?.sms), push: Boolean(row?.push), social: Boolean(row?.social) };
  }

  async setPreferences(audience: string, reader: string, input: NotificationPreferencesDto) {
    if (![input.sms, input.push, input.social].every(value => typeof value === 'boolean')) {
      throw new BadRequestException('Notification channel preferences must be boolean.');
    }
    const _id = audience + ':' + reader;
    const fields = { sms: input.sms as boolean, push: input.push as boolean, social: input.social as boolean };
    try {
      await this.preferences.updateOne({ _id }, { $set: fields }, { upsert: true }).exec();
    } catch (error: any) {
      if (error?.code !== 11000) throw error;
      await this.preferences.updateOne({ _id }, { $set: fields }).exec();
    }
    return fields;
  }
}
