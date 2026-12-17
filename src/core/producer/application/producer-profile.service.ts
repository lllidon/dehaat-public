import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { OrganizationRecord, OrganizationMembershipRecord } from '../../organization/infrastructure/persistence/organization.schema';
import { MembershipStatus, OrganizationMemberRole, OrganizationStatus, OrganizationType } from '../../organization/domain/organization-status';
import { MemberPrincipal } from '../../identity/application/member-identity.service';
import { ProducerProfileRecord } from '../infrastructure/persistence/producer-profile.schema';
import { UpdateProducerProfileDto, ReviewProducerProfileDto } from '../presentation/http/producer.dto';

@Injectable()
export class ProducerProfileService {
  constructor(
    @InjectModel(ProducerProfileRecord.name) private readonly profiles: Model<ProducerProfileRecord>,
    @InjectModel(OrganizationRecord.name) private readonly organizations: Model<OrganizationRecord>,
    @InjectModel(OrganizationMembershipRecord.name) private readonly memberships: Model<OrganizationMembershipRecord>,
  ) {}

  private async assertManager(organizationId: string, member: MemberPrincipal) {
    if (!Types.ObjectId.isValid(organizationId)) throw new BadRequestException('شناسه سازمان معتبر نیست.');
    const [organization, membership] = await Promise.all([
      this.organizations.findOne({ _id: organizationId, type: OrganizationType.PRODUCER, archivedAt: null }).lean().exec(),
      this.memberships.findOne({ organizationId, userId: member.sub, status: MembershipStatus.ACTIVE, roles: { $in: [OrganizationMemberRole.OWNER, OrganizationMemberRole.ADMIN, OrganizationMemberRole.MANAGER] } }).lean().exec(),
    ]);
    if (!organization) throw new NotFoundException('سازمان تولیدکننده پیدا نشد.');
    const isOwner = String(organization.ownerUserId) === String(member.sub);
    if (!isOwner && !membership) throw new ForbiddenException('فقط مالک یا مدیر سازمان تولیدکننده می‌تواند پروفایل را مدیریت کند.');
    return organization;
  }

  async get(organizationId: string, member: MemberPrincipal) {
    await this.assertManager(organizationId, member);
    return this.profiles.findOne({ organizationId }).lean().exec();
  }

  async getForIntegration(organizationId: string, subjectId: string) {
    return this.get(organizationId, { sub: subjectId } as MemberPrincipal);
  }

  async getAuthorizationForIntegration(organizationId: string, subjectId: string) {
    const organization = await this.assertManager(organizationId, { sub: subjectId } as MemberPrincipal);
    if (organization.status !== OrganizationStatus.APPROVED) {
      throw new ForbiddenException('ابتدا باید هویت سازمان تولیدکننده تأیید شود.');
    }
    const profile = await this.profiles.findOne({ organizationId }).lean().exec();
    const productCategoryCodes = Array.isArray(profile?.productCategoryCodes)
      ? [...new Set(profile.productCategoryCodes.map(code => String(code).trim().toUpperCase()).filter(Boolean))]
      : [];
    return {
      isProducer: true,
      approved: profile?.status === 'approved' && productCategoryCodes.length > 0,
      profileStatus: profile?.status ?? 'missing',
      productCategoryCodes,
    };
  }

  async listPublicLocations(organizationIds: string[]) {
    const ids = [...new Set(organizationIds.filter(id => Types.ObjectId.isValid(id)))].slice(0, 100);
    if (!ids.length) return { items: [] };
    const profiles = await this.profiles.find({
      organizationId: { $in: ids.map(id => new Types.ObjectId(id)) },
      status: 'approved',
    }).select('organizationId sites').lean().exec();
    return {
      items: profiles.map(profile => ({
        organizationId: String(profile.organizationId),
        sites: (Array.isArray(profile.sites) ? profile.sites : []).flatMap(site => {
          const latitude = Number(site.latitude);
          const longitude = Number(site.longitude);
          if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
              !Number.isFinite(longitude) || longitude < -180 || longitude > 180) return [];
          return [{
            name: String(site.name ?? 'محل تولید'),
            provinceCode: site.provinceCode ? String(site.provinceCode) : undefined,
            cityCode: site.cityCode ? String(site.cityCode) : undefined,
            latitude,
            longitude,
          }];
        }),
      })),
    };
  }

  async saveForIntegration(organizationId: string, subjectId: string, input: UpdateProducerProfileDto) {
    return this.save(organizationId, input, { sub: subjectId } as MemberPrincipal);
  }

  async submitForIntegration(organizationId: string, subjectId: string) {
    return this.submit(organizationId, { sub: subjectId } as MemberPrincipal);
  }

  async save(organizationId: string, input: UpdateProducerProfileDto, member: MemberPrincipal) {
    await this.assertManager(organizationId, member);
    const existing = await this.profiles.findOne({ organizationId }).exec();
    if (existing && !['draft', 'rejected'].includes(existing.status)) throw new ConflictException('پروفایل پس از ارسال برای بررسی قابل ویرایش نیست.');
    const payload = {
      ...input,
      organizationId: new Types.ObjectId(organizationId),
      createdBy: existing?.createdBy ?? new Types.ObjectId(member.sub),
      updatedBy: new Types.ObjectId(member.sub),
      status: 'draft',
      submittedAt: null,
      reviewedAt: null,
      reviewedBy: null,
      reviewNote: '',
    };
    if (existing) { existing.set(payload); return existing.save(); }
    return this.profiles.create(payload);
  }

  async submit(organizationId: string, member: MemberPrincipal) {
    const organization = await this.assertManager(organizationId, member);
    if (organization.status !== 'approved') throw new ConflictException('ابتدا باید هویت سازمان تأیید شود.');
    const profile = await this.profiles.findOne({ organizationId, status: 'draft' }).exec();
    if (!profile) throw new NotFoundException('ابتدا پیش‌نویس پروفایل تولیدکننده را تکمیل کنید.');
    if (!profile.producerKind || !profile.sites.length || !profile.productCategoryCodes.length) throw new BadRequestException('نوع تولیدکننده، حداقل یک محل تولید و یک دسته محصول الزامی است.');
    profile.status = 'pending_review';
    profile.submittedAt = new Date();
    profile.updatedBy = new Types.ObjectId(member.sub);
    return profile.save();
  }

  listForReview(status = 'pending_review') {
    if (!['draft', 'pending_review', 'approved', 'rejected', 'suspended'].includes(status)) throw new BadRequestException('وضعیت بررسی معتبر نیست.');
    return this.profiles.find({ status }).sort({ submittedAt: 1, createdAt: -1 }).limit(200).lean().exec();
  }

  async review(id: string, input: ReviewProducerProfileDto, reviewerId: string) {
    const profile = await this.profiles.findOne({ _id: id, status: 'pending_review' }).exec();
    if (!profile) throw new NotFoundException('پروفایل در صف بررسی پیدا نشد.');
    if (input.decision !== 'approved' && !input.note?.trim()) throw new BadRequestException('برای رد یا درخواست اصلاح، درج توضیح الزامی است.');
    profile.status = input.decision === 'approved' ? 'approved' : 'rejected';
    profile.reviewedAt = new Date();
    profile.reviewedBy = new Types.ObjectId(reviewerId);
    profile.reviewNote = input.note?.trim() ?? '';
    profile.updatedBy = new Types.ObjectId(reviewerId);
    return profile.save();
  }
}
