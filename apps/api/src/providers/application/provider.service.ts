import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CoreIdentityClient, CoreMemberPrincipal } from '../../core-identity/core-identity.client';
import { ProviderProfileRecord, ServiceListingRecord } from '../infrastructure/provider.schema';
import { CreateServiceListingDto, ReviewProviderProfileDto, UpdateProviderProfileDto } from '../presentation/provider.dto';

@Injectable()
export class ProviderService {
  constructor(
    private readonly identity: CoreIdentityClient,
    @InjectModel(ProviderProfileRecord.name) private readonly profiles: Model<ProviderProfileRecord>,
    @InjectModel(ServiceListingRecord.name) private readonly listings: Model<ServiceListingRecord>,
  ) {}

  async getMine(member: CoreMemberPrincipal) {
    return this.profiles.find({ subjectId: member.sub }).sort({ createdAt: -1 }).lean().exec();
  }

  async saveProfile(member: CoreMemberPrincipal, input: UpdateProviderProfileDto) {
    await this.identity.assertCapability(member.sub, 'service.profile.manage', input.organizationId);
    const organizationId = input.organizationId ?? null;
    const existing = await this.profiles.findOne({ subjectId: member.sub, organizationId }).exec();
    if (existing && !['draft', 'rejected'].includes(existing.status)) throw new ConflictException('پروفایل پس از ارسال برای بررسی قابل ویرایش نیست.');
    const payload = {
      ...input, subjectId: member.sub, organizationId,
      status: 'draft', submittedAt: null, reviewedAt: null, reviewedBy: null, reviewNote: '',
    };
    if (existing) { existing.set(payload); return existing.save(); }
    return this.profiles.create(payload);
  }

  async submitProfile(member: CoreMemberPrincipal, profileId: string) {
    if (!Types.ObjectId.isValid(profileId)) throw new BadRequestException('شناسه پروفایل معتبر نیست.');
    const profile = await this.profiles.findOne({ _id: profileId, subjectId: member.sub, status: 'draft' }).exec();
    if (!profile) throw new NotFoundException('پیش‌نویس پروفایل پیدا نشد.');
    await this.identity.assertCapability(member.sub, 'service.profile.manage', profile.organizationId ?? undefined);
    const validArea = profile.serviceAreas.some(area => Boolean(area.cityCode || area.provinceCode || (area.latitude != null && area.longitude != null)));
    if (!profile.serviceTypes.length || !validArea) throw new BadRequestException('حداقل یک نوع خدمت و یک محدوده جغرافیایی معتبر الزامی است.');
    profile.status = 'pending_review';
    profile.submittedAt = new Date();
    return profile.save();
  }

  async listListings(member: CoreMemberPrincipal) {
    const profiles = await this.profiles.find({ subjectId: member.sub, status: 'approved' }).select('_id').lean().exec();
    return this.listings.find({ providerProfileId: { $in: profiles.map(item => item._id) }, isActive: true }).sort({ title: 1 }).lean().exec();
  }

  async createListing(member: CoreMemberPrincipal, input: CreateServiceListingDto) {
    if (!Types.ObjectId.isValid(input.profileId)) throw new BadRequestException('شناسه پروفایل معتبر نیست.');
    const profile = await this.profiles.findOne({ _id: input.profileId, subjectId: member.sub, status: 'approved' }).exec();
    if (!profile) throw new ForbiddenException('پروفایل تأییدشده متعلق به حساب شما پیدا نشد.');
    await this.identity.assertCapability(member.sub, 'service.listing.manage', profile.organizationId ?? undefined);
    if (input.pricingModel !== 'negotiable' && input.amountMinor == null) throw new BadRequestException('برای این مدل قیمت‌گذاری مبلغ الزامی است.');
    const { profileId: _profileId, ...listing } = input;
    return this.listings.create({ ...listing, providerProfileId: profile._id, isActive: true });
  }

  async listForIntegration(status = 'pending_review') {
    if (!['draft', 'pending_review', 'approved', 'rejected', 'suspended'].includes(status)) throw new BadRequestException('وضعیت بررسی معتبر نیست.');
    return this.profiles.find({ status }).sort({ submittedAt: 1, createdAt: -1 }).limit(200).lean().exec();
  }

  async reviewFromPlatform(profileId: string, input: ReviewProviderProfileDto) {
    if (!Types.ObjectId.isValid(profileId)) throw new BadRequestException('شناسه پروفایل معتبر نیست.');
    const profile = await this.profiles.findOne({ _id: profileId, status: 'pending_review' }).exec();
    if (!profile) throw new NotFoundException('پروفایل در صف بررسی پیدا نشد.');
    if (input.decision === 'rejected' && !input.note?.trim()) throw new BadRequestException('برای رد پروفایل درج توضیح الزامی است.');
    profile.status = input.decision;
    profile.reviewedAt = new Date();
    profile.reviewedBy = 'core-panel';
    profile.reviewNote = input.note?.trim() ?? '';
    return profile.save();
  }

  async listForReview(member: CoreMemberPrincipal, status = 'pending_review') {
    await this.identity.assertCapability(member.sub, 'service.provider.review');
    if (!['draft', 'pending_review', 'approved', 'rejected', 'suspended'].includes(status)) throw new BadRequestException('وضعیت بررسی معتبر نیست.');
    return this.profiles.find({ status }).sort({ submittedAt: 1, createdAt: -1 }).limit(200).lean().exec();
  }

  async review(member: CoreMemberPrincipal, profileId: string, input: ReviewProviderProfileDto) {
    await this.identity.assertCapability(member.sub, 'service.provider.review');
    const profile = await this.profiles.findOne({ _id: profileId, status: 'pending_review' }).exec();
    if (!profile) throw new NotFoundException('پروفایل در صف بررسی پیدا نشد.');
    if (input.decision === 'rejected' && !input.note?.trim()) throw new BadRequestException('برای رد پروفایل درج توضیح الزامی است.');
    profile.status = input.decision;
    profile.reviewedAt = new Date();
    profile.reviewedBy = member.sub;
    profile.reviewNote = input.note?.trim() ?? '';
    return profile.save();
  }

  async assertProfileOwner(member: CoreMemberPrincipal, profileId: Types.ObjectId) {
    const profile = await this.profiles.findOne({ _id: profileId, subjectId: member.sub }).lean().exec();
    if (!profile) throw new ForbiddenException('این مأموریت متعلق به حساب شما نیست.');
    return profile;
  }
}
