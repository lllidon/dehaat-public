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

  async getWorkspaceAccess(member: CoreMemberPrincipal) {
    const capabilities = [
      'service.producer.access',
      'service.driver.access',
      'service.inspection.access',
      'service.provider.access',
      'service.profile.manage',
      'service.listing.manage',
      'service.assignment.accept',
      'service.job.update',
    ] as const;
    const checks = await Promise.all(capabilities.map(async capability => [
      capability,
      await this.identity.hasCapability(member.sub, capability),
    ] as const));
    const grants = Object.fromEntries(checks) as Record<(typeof capabilities)[number], boolean>;
    return {
      roles: {
        producer: grants['service.producer.access'],
        driver: grants['service.driver.access'],
        inspector: grants['service.inspection.access'],
        serviceProvider: grants['service.provider.access'],
      },
      permissions: {
        manageProfile: grants['service.profile.manage'],
        manageListings: grants['service.listing.manage'],
        acceptAssignments: grants['service.assignment.accept'],
        updateJobs: grants['service.job.update'],
      },
    };
  }

  async getProducerAuthorization(member: CoreMemberPrincipal, organizationId: string) {
    await this.identity.assertCapability(member.sub, 'service.producer.access');
    return this.identity.getProducerAuthorization(member.sub, organizationId);
  }

  async saveProfile(member: CoreMemberPrincipal, input: UpdateProviderProfileDto) {
    await this.identity.assertCapability(member.sub, 'service.profile.manage', input.organizationId);
    const organizationId = input.organizationId ?? null;
    const existing = await this.profiles.findOne({ subjectId: member.sub, organizationId }).exec();
    if (existing && !['draft', 'rejected'].includes(existing.status)) throw new ConflictException('پروفایل پس از ارسال برای بررسی قابل ویرایش نیست.');
    const payload = {
      ...input, subjectId: member.sub, organizationId,
      providerCategory: input.providerCategory ?? 'general',
      qualificationData: input.qualificationData ?? {},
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
    if (JSON.stringify(profile.qualificationData ?? {}).length > 12000) throw new BadRequestException('اطلاعات صلاحیت بیش از حد مجاز است.');
    this.validateCategoryQualification(profile.providerCategory, profile.qualificationData ?? {}, profile.credentials ?? []);
    const expiredCredentials = (profile.credentials ?? []).filter(item => item.expiresAt && new Date(item.expiresAt).getTime() <= Date.now());
    if (expiredCredentials.length) throw new BadRequestException('مدارک منقضی‌شده را پیش از ارسال پرونده اصلاح کنید.');
    profile.status = 'pending_review';
    profile.submittedAt = new Date();
    return profile.save();
  }

  private validateCategoryQualification(category: string, data: Record<string, any>, credentials: any[]) {
    const hasDocument = (key: string) => typeof data[key] === 'string' && data[key].startsWith('provider-credentials/');
    const hasCredential = credentials.some(item => typeof item.storageKey === 'string' && item.storageKey.startsWith('provider-credentials/'));
    if (category === 'transport') {
      if (!String(data.vehicleType ?? '').trim() || !Number.isInteger(Number(data.manufactureYear)) ||
          Number(data.manufactureYear) < 1950 || Number(data.manufactureYear) > new Date().getFullYear() + 1 ||
          !Number.isFinite(Number(data.capacityKg)) || Number(data.capacityKg) <= 0 ||
          typeof data.refrigerated !== 'boolean' || !hasDocument('vehicleCardStorageKey') || !hasDocument('drivingLicenseStorageKey')) {
        throw new BadRequestException('برای ارائه‌دهنده حمل‌ونقل، نوع خودرو، سال ساخت، ظرفیت، وضعیت یخچال‌دار و کلید مدارک کارت خودرو و گواهینامه الزامی است.');
      }
    } else if (category === 'producer') {
      if (!Array.isArray(data.products) || !data.products.length ||
          !Number.isFinite(Number(data.farmAreaHectares)) || Number(data.farmAreaHectares) <= 0) {
        throw new BadRequestException('برای تولیدکننده، حداقل یک محصول قابل عرضه و مساحت باغ یا مزرعه الزامی است.');
      }
    } else if (category === 'inspector') {
      if (!/^\d{10}$/.test(String(data.nationalId ?? '')) || !hasCredential) {
        throw new BadRequestException('برای بازرس، کد ملی معتبر و حداقل یک مدرک صلاحیت با کلید فایل الزامی است.');
      }
    } else if (category === 'specialist') {
      if (!String(data.specialty ?? '').trim() || !hasCredential) {
        throw new BadRequestException('برای خدمات تخصصی، عنوان تخصص و حداقل یک مدرک یا گواهینامه الزامی است.');
      }
    } else if (category === 'warehouse') {
      if (!String(data.storageType ?? '').trim() ||
          !Number.isFinite(Number(data.capacityTons)) || Number(data.capacityTons) <= 0) {
        throw new BadRequestException('برای انبارداری، نوع فضای نگهداری و ظرفیت به تن الزامی است.');
      }
    }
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
    if (input.minimumQuantity != null && input.maximumQuantity != null && input.minimumQuantity > input.maximumQuantity) throw new BadRequestException('حداقل مقدار خدمت نمی‌تواند از حداکثر مقدار بیشتر باشد.');
    if (input.effectiveFrom && input.effectiveTo && new Date(input.effectiveFrom) >= new Date(input.effectiveTo)) throw new BadRequestException('بازه اعتبار قیمت خدمت معتبر نیست.');
    const { profileId: _profileId, effectiveFrom, effectiveTo, ...listing } = input;
    return this.listings.create({ ...listing, effectiveFrom: effectiveFrom ? new Date(effectiveFrom) : null, effectiveTo: effectiveTo ? new Date(effectiveTo) : null, providerProfileId: profile._id, isActive: true });
  }

  async listPublicListings(query: { serviceCode?: string; search?: string; provinceCode?: string; cityCode?: string; page?: number; limit?: number }) {
    const now = new Date();
    const page = Math.max(1, Number(query.page ?? 1));
    const limit = Math.min(100, Math.max(1, Number(query.limit ?? 24)));
    const profileFilter: any = { status: 'approved' };
    if (query.serviceCode) profileFilter.serviceTypes = query.serviceCode;
    if (query.provinceCode) profileFilter['serviceAreas.provinceCode'] = query.provinceCode;
    if (query.cityCode) profileFilter['serviceAreas.cityCode'] = query.cityCode;
    const profiles = await this.profiles.find(profileFilter)
      .select('_id displayName providerKind providerCategory serviceTypes serviceAreas biography credentials')
      .lean().exec();
    const eligibleProfiles = profiles.filter(profile =>
      !(profile.credentials ?? []).some((credential: any) => credential.expiresAt && new Date(credential.expiresAt).getTime() <= now.getTime()),
    );
    const profileMap = new Map(eligibleProfiles.map(profile => [String(profile._id), profile]));
    const searchTerm = query.search?.trim().toLocaleLowerCase();
    const filter: any = {
      providerProfileId: { $in: eligibleProfiles.map(profile => profile._id) },
      isActive: true,
      $and: [
        { $or: [{ effectiveFrom: null }, { effectiveFrom: { $exists: false } }, { effectiveFrom: { $lte: now } }] },
        { $or: [{ effectiveTo: null }, { effectiveTo: { $exists: false } }, { effectiveTo: { $gt: now } }] },
      ],
    };
    if (query.serviceCode) filter.serviceCode = query.serviceCode;
    const allItems = await this.listings.find(filter).sort({ title: 1, createdAt: -1 }).limit(5000).lean().exec();
    const matchedItems = searchTerm ? allItems.filter(item => [item.title, item.description, item.serviceCode].some(value => String(value ?? '').toLocaleLowerCase().includes(searchTerm))) : allItems;
    const total = matchedItems.length;
    const items = matchedItems.slice((page - 1) * limit, page * limit);
    return {
      items: items.map(item => ({
        ...item,
        provider: profileMap.get(String(item.providerProfileId)) ? {
          displayName: profileMap.get(String(item.providerProfileId))!.displayName,
          providerKind: profileMap.get(String(item.providerProfileId))!.providerKind,
          providerCategory: profileMap.get(String(item.providerProfileId))!.providerCategory,
          serviceTypes: profileMap.get(String(item.providerProfileId))!.serviceTypes,
          serviceAreas: profileMap.get(String(item.providerProfileId))!.serviceAreas,
          biography: profileMap.get(String(item.providerProfileId))!.biography,
        } : null,
      })),
      total, page, limit,
    };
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
    if (input.decision === 'approved') {
      if ((profile.credentials ?? []).some(item => item.expiresAt && new Date(item.expiresAt).getTime() <= Date.now())) throw new BadRequestException('پرونده دارای مدرک منقضی‌شده است و قابل تأیید نیست.');
      profile.credentialsVerifiedAt = new Date();
      profile.credentialsVerifiedBy = 'core-panel';
    } else {
      profile.credentialsVerifiedAt = null;
      profile.credentialsVerifiedBy = null;
    }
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
    if (input.decision === 'approved') {
      if ((profile.credentials ?? []).some(item => item.expiresAt && new Date(item.expiresAt).getTime() <= Date.now())) throw new BadRequestException('پرونده دارای مدرک منقضی‌شده است و قابل تأیید نیست.');
      profile.credentialsVerifiedAt = new Date();
      profile.credentialsVerifiedBy = member.sub;
    } else {
      profile.credentialsVerifiedAt = null;
      profile.credentialsVerifiedBy = null;
    }
    return profile.save();
  }

  async assertProfileOwner(member: CoreMemberPrincipal, profileId: Types.ObjectId) {
    const profile = await this.profiles.findOne({ _id: profileId, subjectId: member.sub }).lean().exec();
    if (!profile) throw new ForbiddenException('این مأموریت متعلق به حساب شما نیست.');
    return profile;
  }
}
