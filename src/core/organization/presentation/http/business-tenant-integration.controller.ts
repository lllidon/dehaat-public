import { BadRequestException, Body, Controller, ForbiddenException, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { InjectModel } from '@nestjs/mongoose';
import { ConfigService } from '@nestjs/config';
import { Model, Types } from 'mongoose';
import { CoreIntegrationGuard } from '../../../../platform/http/guards/core-integration.guard';
import { MemberIdentityService } from '../../../identity/application/member-identity.service';
import { OrganizationRecord, OrganizationMembershipRecord, TenantRegistryRecord } from '../../infrastructure/persistence/organization.schema';
import { MembershipStatus, OrganizationMemberRole, OrganizationStatus, TenantStatus } from '../../domain/organization-status';
import { IsMongoId, IsOptional, IsString, Length, Matches, MaxLength } from 'class-validator';
import { CapabilityGrantRecord } from '../../../identity/infrastructure/persistence/member-identity.schema';

class ResolveBusinessTenantSelectorDto {
  @IsOptional() @IsMongoId() businessId?: string;
  @IsOptional() @IsString() @Matches(/^[a-z0-9][a-z0-9-]{1,39}$/i) businessCode?: string;
  @IsOptional() @IsString() @Length(2, 160) @MaxLength(160) businessName?: string;
}

class ResolveBusinessTenantDto {
  @IsString() @Length(20, 8192) token!: string;
  @IsOptional() @IsMongoId() organizationId?: string;
  @IsOptional() @IsString() @Matches(/^[a-z0-9][a-z0-9-]{1,39}$/i) organizationCode?: string;
}

@ApiTags('Integration / Business Tenants')
@Controller('integration/business-tenants')
@UseGuards(CoreIntegrationGuard)
export class BusinessTenantIntegrationController {
  constructor(
    private readonly identity: MemberIdentityService,
    private readonly config: ConfigService,
    @InjectModel(OrganizationRecord.name) private readonly organizations: Model<OrganizationRecord>,
    @InjectModel(OrganizationMembershipRecord.name) private readonly memberships: Model<OrganizationMembershipRecord>,
    @InjectModel(TenantRegistryRecord.name) private readonly tenants: Model<TenantRegistryRecord>,
    @InjectModel(CapabilityGrantRecord.name) private readonly grants: Model<CapabilityGrantRecord>,
  ) {}


  @Post('resolve')
  async resolve(@Body() input: ResolveBusinessTenantSelectorDto) {
    const selectors = [input.businessId, input.businessCode, input.businessName].filter(Boolean);
    if (selectors.length !== 1) throw new BadRequestException('فقط یکی از شناسه، کد یا نام سازمان را ارسال کنید.');
    const query = input.businessId ? { _id: input.businessId }
      : input.businessCode ? { code: input.businessCode.toLowerCase() }
      : { name: input.businessName };
    const organization = await this.organizations.findOne({ ...query, status: OrganizationStatus.APPROVED, archivedAt: null } as any).lean().exec();
    if (!organization) throw new ForbiddenException('سازمان تأییدشده‌ای با این مشخصات پیدا نشد.');
    if (!['company', 'sole_proprietor', 'cooperative', 'producer', 'logistics_provider'].includes(organization.type)) {
      throw new ForbiddenException('این نوع سازمان فضای کاری Business ندارد.');
    }
    let tenant = await this.tenants.findOne({ organizationId: organization._id }).lean().exec();
    if (!tenant) {
      const databaseAlias = 'dehaat_' + String(organization.code).toLowerCase();
      if (!/^[a-zA-Z0-9_-]{1,63}$/.test(databaseAlias)) throw new ForbiddenException('شناسه دیتابیس سازمان معتبر نیست.');
      try {
        const createdTenant = await this.tenants.create({
          organizationId: organization._id, tenantKey: String(organization.slug).toLowerCase(),
          region: 'default', databaseAlias, schemaVersion: '1', status: TenantStatus.ACTIVE,
          provisionedAt: new Date(), createdBy: organization.ownerUserId,
        });
        tenant = createdTenant.toObject() as any;
      } catch (error: any) {
        if (error?.code !== 11000) throw error;
        tenant = await this.tenants.findOne({ organizationId: organization._id }).lean().exec();
      }
    }
    if (!tenant || tenant.status !== TenantStatus.ACTIVE) throw new ForbiddenException('فضای کاری این سازمان فعال نیست.');
    return {
      tenantId: String(organization._id), businessId: String(organization._id),
      businessCode: String(organization.code).toUpperCase(),
      clusterId: this.config.get<string>('CORE_TENANT_CLUSTER_ID', 'default'),
      databaseName: tenant.databaseAlias, schemaVersion: 1,
      business: { coreMemberId: String(organization.ownerUserId), name: organization.name, phone: organization.contact?.phone, email: organization.contact?.email, code: String(organization.code).toUpperCase(), organizationType: organization.type },
    };
  }

  @Post('resolve-for-member')
  async resolveForMember(@Body() input: ResolveBusinessTenantDto) {
    if (Boolean(input.organizationId) === Boolean(input.organizationCode)) throw new ForbiddenException('یک شناسه یا کد سازمان ارسال کنید.');
    const member = await this.identity.verifyMemberToken(input.token, 'dehaat-business-api');
    const organizationQuery = input.organizationId ? { _id: input.organizationId } : { code: input.organizationCode!.toLowerCase() };
    const organization = await this.organizations.findOne({ ...organizationQuery, status: OrganizationStatus.APPROVED, archivedAt: null } as any).lean().exec();
    const membership = organization ? await this.memberships.findOne({ organizationId: organization._id, userId: member.sub, status: MembershipStatus.ACTIVE }).lean().exec() : null;
    if (!organization || !membership) throw new ForbiddenException('عضویت فعال در کسب‌وکار تأییدشده وجود ندارد.');
    if (!['company', 'sole_proprietor', 'cooperative', 'producer', 'logistics_provider'].includes(organization.type)) {
      throw new ForbiddenException('این نوع سازمان فضای کاری Business ندارد.');
    }

    let tenant = await this.tenants.findOne({ organizationId: organization._id }).lean().exec();
    if (!tenant) {
      const tenantKey = String(organization.slug).toLowerCase();
      const databaseAlias = 'dehaat_' + String(organization.code).toLowerCase();
      if (!/^[a-zA-Z0-9_-]{1,63}$/.test(databaseAlias)) throw new ForbiddenException('شناسه دیتابیس سازمان معتبر نیست.');
      try {
        const createdTenant = await this.tenants.create({
          organizationId: organization._id, tenantKey, region: 'default', databaseAlias,
          schemaVersion: '1', status: TenantStatus.ACTIVE, provisionedAt: new Date(), createdBy: organization.ownerUserId,
        });
        tenant = createdTenant.toObject() as any;
      } catch (error: any) {
        if (error?.code !== 11000) throw error;
        tenant = await this.tenants.findOne({ organizationId: organization._id }).lean().exec();
      }
    }
    if (!tenant || tenant.status !== TenantStatus.ACTIVE) throw new ForbiddenException('فضای کاری این سازمان فعال نیست.');

    const role = membership.roles?.includes(OrganizationMemberRole.OWNER) ? 'owner'
      : membership.roles?.some(value => [OrganizationMemberRole.ADMIN, OrganizationMemberRole.MANAGER].includes(value)) ? 'management'
      : membership.roles?.includes(OrganizationMemberRole.VIEWER) ? 'viewer' : 'sales';

    const now = new Date();
    const grants = await this.grants.find({ subjectId: new Types.ObjectId(member.sub), organizationId: organization._id, status: 'active', validFrom: { $lte: now }, $or: [{ validUntil: null }, { validUntil: { $gt: now } }] }).select('capability').lean().exec();
    return {
      tenantId: String(organization._id), businessId: String(organization._id),
      businessCode: String(organization.code).toUpperCase(),
      clusterId: this.config.get<string>('CORE_TENANT_CLUSTER_ID', 'default'),
      databaseName: tenant.databaseAlias,
      schemaVersion: 1,
      business: { coreMemberId: member.sub, name: organization.name, phone: organization.contact?.phone, email: organization.contact?.email, code: String(organization.code).toUpperCase(), organizationType: organization.type },
      member: { id: member.sub, name: member.name, email: member.email, phone: member.phone },
      membership: { id: String(membership._id), roles: membership.roles, businessRole: role },
      capabilities: grants.map(grant => grant.capability),
    };
  }
}
