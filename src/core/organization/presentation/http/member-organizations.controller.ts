import { Body, Controller, Get, Param, Post, Req, UseGuards, BadRequestException, ConflictException, NotFoundException, ForbiddenException } from '@nestjs/common';
import { OmitType, ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { MemberAccessGuard, MemberRequest } from '../../../identity/presentation/http/guards/member-access.guard';
import { OrganizationRecord, OrganizationMembershipRecord, OrganizationReviewRecord } from '../../infrastructure/persistence/organization.schema';
import { MembershipStatus, OrganizationMemberRole, OrganizationStatus } from '../../domain/organization-status';
import { CreateOrganizationApplicationDto } from './dto/organization-application.dto';

class CreateMemberOrganizationDto extends OmitType(CreateOrganizationApplicationDto, ['ownerUserId'] as const) {}

@ApiTags('Member / Organizations')
@ApiBearerAuth()
@Controller('identity/member/organizations')
@UseGuards(MemberAccessGuard)
export class MemberOrganizationsController {
  constructor(
    @InjectModel(OrganizationRecord.name) private readonly organizations: Model<OrganizationRecord>,
    @InjectModel(OrganizationMembershipRecord.name) private readonly memberships: Model<OrganizationMembershipRecord>,
    @InjectModel(OrganizationReviewRecord.name) private readonly reviews: Model<OrganizationReviewRecord>,
  ) {}

  @Get()
  async list(@Req() request: MemberRequest) {
    const memberships = await this.memberships.find({ userId: request.member.sub, status: MembershipStatus.ACTIVE }).lean().exec();
    const ids = memberships.map(item => item.organizationId);
    const organizations = await this.organizations.find({ _id: { $in: ids }, archivedAt: null })
      .select('name code slug type status contact logoStorageKey').sort({ name: 1 }).lean().exec();
    const membershipByOrganization = new Map(memberships.map(item => [String(item.organizationId), item]));
    return organizations.map(org => ({
      id: String(org._id), name: org.name, code: org.code, slug: org.slug, type: org.type, status: org.status,
      roles: membershipByOrganization.get(String(org._id))?.roles ?? [],
    }));
  }

  @Post()
  async create(@Body() input: CreateMemberOrganizationDto, @Req() request: MemberRequest) {
    const ownerId = new Types.ObjectId(request.member.sub);
    const duplicate = await this.organizations.exists({ $or: [{ code: input.code }, { slug: input.slug }, ...(input.nationalId ? [{ nationalId: input.nationalId }] : [])], archivedAt: null });
    if (duplicate) throw new ConflictException('کد، نامک یا شناسه ملی سازمان قبلاً ثبت شده است.');
    const organization = await this.organizations.create({
      ...input, ownerUserId: ownerId, createdBy: ownerId, updatedBy: ownerId,
      status: OrganizationStatus.DRAFT, documents: (input.documents ?? []).map(document => ({ ...document, uploadedBy: ownerId, uploadedAt: new Date() })),
    });
    await this.memberships.create({
      organizationId: organization._id, userId: ownerId, roles: [OrganizationMemberRole.OWNER], status: MembershipStatus.ACTIVE,
      acceptedAt: new Date(), isDefault: true, createdBy: ownerId,
    });
    return { id: String(organization._id), name: organization.name, type: organization.type, status: organization.status };
  }

  @Post(':id/submit')
  async submit(@Param('id') id: string, @Req() request: MemberRequest) {
    if (!Types.ObjectId.isValid(id)) throw new BadRequestException('شناسه سازمان معتبر نیست.');
    const ownerId = new Types.ObjectId(request.member.sub);
    const membership = await this.memberships.findOne({ organizationId: id, userId: ownerId, status: MembershipStatus.ACTIVE, roles: { $in: [OrganizationMemberRole.OWNER, OrganizationMemberRole.ADMIN] } }).lean().exec();
    if (!membership) throw new ForbiddenException('فقط مالک یا مدیر سازمان می‌تواند درخواست را ارسال کند.');
    const organization = await this.organizations.findOneAndUpdate(
      { _id: id, ownerUserId: ownerId, status: { $in: [OrganizationStatus.DRAFT, OrganizationStatus.REJECTED] }, archivedAt: null },
      { $set: { status: OrganizationStatus.PENDING_REVIEW, submittedAt: new Date(), updatedBy: ownerId, rejectionReason: null, rejectedAt: null, rejectedBy: null } },
      { returnDocument: 'after' },
    ).exec();
    if (!organization) throw new ConflictException('سازمان در وضعیت قابل ارسال نیست.');
    await this.reviews.create({ organizationId: organization._id, submittedBy: ownerId, decision: 'submitted', documentStorageKeys: organization.documents.map(item => item.storageKey), occurredAt: new Date() });
    return { id: String(organization._id), status: organization.status };
  }
}

