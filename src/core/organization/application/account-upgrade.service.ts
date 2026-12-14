import { BadRequestException, ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { randomBytes } from 'node:crypto';
import { AccountUpgradeRequestRecord } from '../infrastructure/persistence/account-upgrade.schema';
import { OrganizationRecord, OrganizationMembershipRecord, OrganizationReviewRecord } from '../infrastructure/persistence/organization.schema';
import { CustomerRoleRecord, RoleRecord } from '../../identity/infrastructure/persistence/iam.schema';
import { CapabilityGrantRecord, MemberAccountRecord } from '../../identity/infrastructure/persistence/member-identity.schema';
import { MembershipStatus, OrganizationMemberRole, OrganizationStatus, OrganizationType } from '../domain/organization-status';

type UpgradeInput = {
  requestedRoles: string[];
  organizationName: string;
  organizationType?: string;
  nationalId?: string;
  provinceCode?: string;
  cityCode?: string;
  address?: string;
  activityDescription: string;
  applicantNote?: string;
};

const roleDefinitions: Record<string, { name: string; scopes: string[] }> = {
  dehaat_workspace: { name: 'عضو پنل دهات', scopes: ['self'] },
  producer: { name: 'تولیدکننده', scopes: ['self', 'business', 'province', 'county', 'city', 'village'] },
  business_owner: { name: 'مالک کسب‌وکار', scopes: ['self', 'business'] },
  service_provider: { name: 'ارائه‌دهنده خدمات', scopes: ['self', 'business', 'province', 'county', 'city', 'village'] },
  driver: { name: 'راننده', scopes: ['self', 'business', 'province', 'county', 'city'] },
  inspector: { name: 'ناظر و بازرس', scopes: ['province', 'county', 'city', 'village', 'resource'] },
};

@Injectable()
export class AccountUpgradeService {
  constructor(
    @InjectModel(AccountUpgradeRequestRecord.name) private readonly requests: Model<AccountUpgradeRequestRecord>,
    @InjectModel(OrganizationRecord.name) private readonly organizations: Model<OrganizationRecord>,
    @InjectModel(OrganizationMembershipRecord.name) private readonly memberships: Model<OrganizationMembershipRecord>,
    @InjectModel(OrganizationReviewRecord.name) private readonly organizationReviews: Model<OrganizationReviewRecord>,
    @InjectModel(RoleRecord.name) private readonly roles: Model<RoleRecord>,
    @InjectModel(CustomerRoleRecord.name) private readonly assignments: Model<CustomerRoleRecord>,
    @InjectModel(CapabilityGrantRecord.name) private readonly capabilityGrants: Model<CapabilityGrantRecord>,
    @InjectModel(MemberAccountRecord.name) private readonly members: Model<MemberAccountRecord>,
  ) {}

  async getForCustomer(memberId: string, customerId: string) {
    const customerObjectId = new Types.ObjectId(customerId);
    const [requests, assignments, organizations, approvedRequest] = await Promise.all([
      this.requests.find({ customerId: customerObjectId }).sort({ createdAt: -1 }).limit(20).lean().exec(),
      this.assignments.find({ customerId: customerObjectId, status: 'active' }).lean().exec(),
      this.organizations.find({ ownerUserId: new Types.ObjectId(memberId), archivedAt: null })
        .select('name code type status').sort({ createdAt: -1 }).lean().exec(),
      this.requests.exists({ customerId: customerObjectId, status: 'approved' }),
    ]);
    const roleIds = assignments.map(item => item.roleId);
    const roleRecords = roleIds.length ? await this.roles.find({ _id: { $in: roleIds } }).select('code name').lean().exec() : [];
    const activeRoles = roleRecords.map(role => role.code);
    const latestRequest = requests[0] ?? null;
    return {
      requests,
      latestRequest,
      activeRoles,
      organizations: organizations.map(item => ({
        id: String(item._id), name: item.name, code: item.code, type: item.type, status: item.status,
      })),
      workspaceAccess: activeRoles.includes('dehaat_workspace') && Boolean(approvedRequest),
    };
  }

  async submit(member: { id: string; phone?: string }, customerId: string, input: UpgradeInput) {
    if (!Types.ObjectId.isValid(member.id) || !Types.ObjectId.isValid(customerId)) {
      throw new BadRequestException('حساب مرکزی یا پروفایل مشتری معتبر نیست.');
    }
    const customerObjectId = new Types.ObjectId(customerId);
    const memberObjectId = new Types.ObjectId(member.id);
    const requestedRoles = [...new Set(input.requestedRoles)];
    if (!requestedRoles.length || requestedRoles.some(code => !roleDefinitions[code] || code === 'dehaat_workspace')) {
      throw new BadRequestException('نوع همکاری انتخاب‌شده معتبر نیست.');
    }

    const activeRoleKeys = requestedRoles.map(code => customerId + ':' + code);
    const [activeRoleRequest, legacyActiveRequest] = await Promise.all([
      this.requests.findOne({
        status: { $in: ['submitted', 'under_review'] },
        activeRoleKeys: { $in: activeRoleKeys },
      }).lean().exec(),
      this.requests.findOne({
        activeRequestKey: customerId,
        activeRoleKeys: { $exists: false },
        status: { $in: ['submitted', 'under_review'] },
      }).select('requestedRoles').lean().exec(),
    ]);
    const legacyRoleConflict = legacyActiveRequest?.requestedRoles.some(code => requestedRoles.includes(code)) ?? false;
    if (activeRoleRequest || legacyRoleConflict) {
      throw new ConflictException('برای یکی از خدمات انتخاب‌شده، درخواست فعالی دارید. وضعیت درخواست‌های قبلی را بررسی کنید.');
    }

    const existingAssignments = await this.assignments.find({ customerId: customerObjectId, status: 'active' }).lean().exec();
    const existingRoleIds = existingAssignments.map(item => item.roleId);
    const existingRoles = existingRoleIds.length
      ? await this.roles.find({ _id: { $in: existingRoleIds } }).select('code').lean().exec()
      : [];
    const existingCodes = new Set(existingRoles.map(item => item.code));
    if (requestedRoles.some(code => existingCodes.has(code))) {
      throw new ConflictException('برخی از نقش‌های انتخاب‌شده از قبل برای حساب شما فعال هستند.');
    }

    const organizationType: OrganizationType = requestedRoles.includes('producer')
      ? OrganizationType.PRODUCER
      : requestedRoles.includes('business_owner')
        ? ((input.organizationType as OrganizationType | undefined) ?? OrganizationType.SOLE_PROPRIETOR)
        : OrganizationType.LOGISTICS_PROVIDER;
    const suffix = randomBytes(3).toString('hex');
    const code = ('dh' + member.id.slice(-8) + suffix).toLowerCase();
    const slug = ('dehaat-' + member.id.slice(-8) + '-' + suffix).toLowerCase();
    let organization: { _id: Types.ObjectId; code: string; name: string } | null = null;

    try {
      organization = await this.organizations.create({
        name: input.organizationName.trim(), code, slug, type: organizationType,
        nationalId: input.nationalId?.trim() || undefined,
        description: input.activityDescription.trim(),
        contact: { phone: member.phone },
        addresses: [{
          type: 'headquarters',
          ...(input.provinceCode ? { provinceCode: input.provinceCode } : {}),
          ...(input.cityCode ? { cityCode: input.cityCode } : {}),
          ...(input.address?.trim() ? { address: input.address.trim() } : {}),
          isPrimary: true,
        }],
        ownerUserId: memberObjectId, status: OrganizationStatus.DRAFT, documents: [],
        createdBy: memberObjectId, updatedBy: memberObjectId,
      });
      await this.memberships.create({
        organizationId: organization._id, userId: memberObjectId,
        roles: [OrganizationMemberRole.OWNER], status: MembershipStatus.ACTIVE,
        acceptedAt: new Date(), isDefault: true, createdBy: memberObjectId,
      });
      const request = await this.requests.create({
        memberId: memberObjectId, customerId: customerObjectId, requestedRoles,
        organization: {
          name: input.organizationName.trim(), type: organizationType,
          nationalId: input.nationalId?.trim() || undefined,
          provinceCode: input.provinceCode, cityCode: input.cityCode,
          address: input.address?.trim() || undefined,
        },
        activityDescription: input.activityDescription.trim(),
        applicantNote: input.applicantNote?.trim() || undefined,
        organizationId: organization._id, status: 'submitted',
        activeRoleKeys, submittedAt: new Date(),
      });
      return {
        request: {
          id: String(request._id), status: request.status, requestedRoles: request.requestedRoles,
          organization: request.organization, activityDescription: request.activityDescription,
          submittedAt: request.submittedAt,
        },
        organization: { id: String(organization._id), code: organization.code, name: organization.name },
      };
    } catch (error: any) {
      if (organization?._id) {
        await this.memberships.deleteOne({ organizationId: organization._id, userId: memberObjectId }).exec();
        await this.organizations.deleteOne({ _id: organization._id, status: OrganizationStatus.DRAFT }).exec();
      }
      if (error?.code === 11000) throw new ConflictException('درخواست فعال یا شناسه سازمان تکراری است؛ دوباره تلاش کنید.');
      throw error;
    }
  }

  async listForReview(status = 'submitted') {
    const allowed = ['submitted', 'under_review', 'approved', 'rejected', 'all'];
    if (!allowed.includes(status)) throw new BadRequestException('وضعیت درخواست معتبر نیست.');
    const requests = await this.requests.find(status === 'all' ? {} : { status })
      .sort({ submittedAt: 1, createdAt: 1 }).limit(300).lean().exec();
    const memberIds = [...new Set(requests.map(request => String(request.memberId)))];
    const members = memberIds.length
      ? await this.members.find({ _id: { $in: memberIds } }).select('_id name phone email').lean().exec()
      : [];
    const applicants = new Map(members.map(member => [String(member._id), {
      name: member.name, phone: member.phone, email: member.email,
    }]));
    return requests.map(request => ({
      ...request,
      applicant: applicants.get(String(request.memberId)) ?? null,
    }));
  }

  private async ensureRole(code: string) {
    const definition = roleDefinitions[code];
    if (!definition) throw new BadRequestException('نقش درخواستی معتبر نیست.');
    return this.roles.findOneAndUpdate(
      { code },
      { $setOnInsert: { code, name: definition.name, description: 'نقش سیستمی دهات', isSystem: true, isActive: true, requiresApproval: true, allowedScopeTypes: definition.scopes } },
      { upsert: true, new: true },
    ).exec();
  }

  private async grantRole(customerId: Types.ObjectId, roleCode: string, reviewerId: Types.ObjectId, now: Date) {
    const role = await this.ensureRole(roleCode);
    if (!role.isActive) throw new ForbiddenException('نقش موردنیاز غیرفعال است.');
    if (!role.allowedScopeTypes.includes('self')) return false;
    await this.assignments.findOneAndUpdate(
      { customerId, roleId: role._id, scopeType: 'self', scopeId: null },
      {
        $set: { status: 'active', assignedBy: reviewerId, approvedBy: reviewerId, approvedAt: now, validFrom: now, validUntil: null, revokedAt: null },
        $setOnInsert: { customerId, roleId: role._id, scopeType: 'self', scopeId: null },
      },
      { upsert: true, new: true, runValidators: true },
    ).exec();
    return true;
  }

  private async grantProductCapabilities(memberId: Types.ObjectId, organizationId: Types.ObjectId, reviewerId: Types.ObjectId, now: Date) {
    for (const capability of ['catalog.product.create', 'catalog.product.update', 'catalog.product.publish']) {
      await this.capabilityGrants.findOneAndUpdate(
        { subjectId: memberId, organizationId, capability, scopeType: 'organization', status: 'active' },
        {
          $setOnInsert: {
            subjectId: memberId, organizationId, capability, scopeType: 'organization',
            scopeId: String(organizationId), status: 'active', validFrom: now, validUntil: null,
            grantedBy: reviewerId, reason: 'تأیید درخواست ارتقای حساب توسط مدیریت کل',
          },
        },
        { upsert: true, new: true, runValidators: true },
      ).exec();
    }
  }

  async review(requestId: string, reviewerId: string, decision: 'approved' | 'rejected', reviewNote?: string) {
    if (!Types.ObjectId.isValid(requestId) || !Types.ObjectId.isValid(reviewerId)) {
      throw new BadRequestException('شناسه درخواست یا مدیر بررسی‌کننده معتبر نیست.');
    }
    if (decision === 'rejected' && !reviewNote?.trim()) {
      throw new BadRequestException('برای رد درخواست، ذکر دلیل الزامی است.');
    }
    const reviewerObjectId = new Types.ObjectId(reviewerId);
    const request = await this.requests.findOneAndUpdate(
      { _id: requestId, status: 'submitted' },
      { $set: { status: 'under_review' } },
      { new: true },
    ).exec();
    if (!request) throw new ConflictException('این درخواست قبلاً بررسی شده یا در صف بررسی نیست.');

    const now = new Date();
    const organizationId = request.organizationId ?? null;
    const deferredRoles: string[] = [];
    let finalReviewNote = reviewNote?.trim() || '';
    try {
      if (decision === 'approved') {
        await this.grantRole(request.customerId, 'dehaat_workspace', reviewerObjectId, now);
        for (const roleCode of request.requestedRoles) {
          const granted = await this.grantRole(request.customerId, roleCode, reviewerObjectId, now);
          if (!granted) deferredRoles.push(roleCode);
        }
        if (deferredRoles.length) {
          const deferredLabels = deferredRoles.map(code => code === 'inspector' ? 'ناظر و بازرس' : code).join('، ');
          finalReviewNote = [finalReviewNote, 'تخصیص نقش ' + deferredLabels + ' پس از تعیین محدوده جغرافیایی در IAM انجام می‌شود.'].filter(Boolean).join('\n');
        }
        if (organizationId) {
          const organization = await this.organizations.findOneAndUpdate(
            { _id: organizationId, ownerUserId: request.memberId, status: OrganizationStatus.DRAFT },
            { $set: { status: OrganizationStatus.APPROVED, approvedAt: now, approvedBy: reviewerObjectId, updatedBy: reviewerObjectId } },
            { new: true },
          ).exec();
          if (!organization) throw new ConflictException('سازمان مرتبط با درخواست در وضعیت قابل تأیید نیست.');
          await this.organizationReviews.create({
            organizationId, submittedBy: request.memberId, reviewerId: reviewerObjectId,
            decision: 'approved', reason: reviewNote?.trim() || 'تأیید هم‌زمان درخواست ارتقای حساب',
            documentStorageKeys: [], occurredAt: now,
          });
          if (request.requestedRoles.some(code => ['producer', 'business_owner'].includes(code))) {
            await this.grantProductCapabilities(request.memberId, organizationId, reviewerObjectId, now);
          }
        }
      } else if (organizationId) {
        await this.organizations.findOneAndUpdate(
          { _id: organizationId, ownerUserId: request.memberId, status: OrganizationStatus.DRAFT },
          { $set: { status: OrganizationStatus.REJECTED, rejectedAt: now, rejectedBy: reviewerObjectId, rejectionReason: reviewNote!.trim(), updatedBy: reviewerObjectId } },
          { new: true },
        ).exec();
        await this.organizationReviews.create({
          organizationId, submittedBy: request.memberId, reviewerId: reviewerObjectId,
          decision: 'rejected', reason: reviewNote!.trim(), documentStorageKeys: [], occurredAt: now,
        });
      }

      const reviewed = await this.requests.findOneAndUpdate(
        { _id: request._id, status: 'under_review' },
        {
          $set: { status: decision, reviewedBy: reviewerObjectId, reviewedAt: now, reviewNote: finalReviewNote || undefined },
          $unset: { activeRequestKey: 1, activeRoleKeys: 1 },
        },
        { new: true },
      ).lean().exec();
      if (!reviewed) throw new ConflictException('ثبت نتیجه بررسی درخواست ناموفق بود.');
      return reviewed;
    } catch (error) {
      await this.requests.updateOne({ _id: request._id, status: 'under_review' }, { $set: { status: 'submitted' } }).exec();
      throw error;
    }
  }
}
