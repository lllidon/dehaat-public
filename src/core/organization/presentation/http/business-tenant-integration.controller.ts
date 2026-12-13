import { Body, Controller, ForbiddenException, Post, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { InjectModel } from '@nestjs/mongoose';
import { ConfigService } from '@nestjs/config';
import { Model, Types } from 'mongoose';
import { CoreIntegrationGuard } from '../../../../platform/http/guards/core-integration.guard';
import { MemberIdentityService } from '../../../identity/application/member-identity.service';
import { OrganizationRecord, OrganizationMembershipRecord, TenantRegistryRecord } from '../../infrastructure/persistence/organization.schema';
import { IsMongoId, IsString, Length } from 'class-validator';

class ResolveBusinessTenantDto {
  @IsString() @Length(20, 8192) token!: string;
  @IsMongoId() organizationId!: string;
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
  ) {}

  @Post('resolve-for-member')
  async resolveForMember(@Body() input: ResolveBusinessTenantDto) {
    const member = await this.identity.verifyMemberToken(input.token, 'dehaat-business-api');
    const [organization, membership] = await Promise.all([
      this.organizations.findOne({ _id: input.organizationId, status: 'approved', archivedAt: null }).lean().exec(),
      this.memberships.findOne({ organizationId: input.organizationId, userId: member.sub, status: 'active' }).lean().exec(),
    ]);
    if (!organization || !membership) throw new ForbiddenException('عضویت فعال در کسب‌وکار تأییدشده وجود ندارد.');
    if (!['company', 'sole_proprietor', 'cooperative', 'producer'].includes(organization.type)) {
      throw new ForbiddenException('این نوع سازمان فضای کاری Business ندارد.');
    }

    let tenant = await this.tenants.findOne({ organizationId: organization._id }).lean().exec();
    if (!tenant) {
      const tenantKey = String(organization.slug).toLowerCase();
      const databaseAlias = 'dehaat_' + String(organization.code).toLowerCase();
      if (!/^[a-zA-Z0-9_-]{1,63}$/.test(databaseAlias)) throw new ForbiddenException('شناسه دیتابیس سازمان معتبر نیست.');
      try {
        tenant = await this.tenants.create({
          organizationId: organization._id, tenantKey, region: 'default', databaseAlias,
          schemaVersion: '1', status: 'active', provisionedAt: new Date(), createdBy: organization.ownerUserId,
        }).then(document => document.toObject());
      } catch (error: any) {
        if (error?.code !== 11000) throw error;
        tenant = await this.tenants.findOne({ organizationId: organization._id }).lean().exec();
      }
    }
    if (!tenant || tenant.status !== 'active') throw new ForbiddenException('فضای کاری این سازمان فعال نیست.');

    const role = membership.roles?.includes('owner') ? 'owner'
      : membership.roles?.some((value: string) => ['admin', 'manager'].includes(value)) ? 'management'
      : membership.roles?.includes('viewer') ? 'viewer' : 'sales';

    return {
      tenantId: String(organization._id), businessId: String(organization._id),
      businessCode: String(organization.code).toUpperCase(),
      clusterId: this.config.get<string>('CORE_TENANT_CLUSTER_ID', 'default'),
      databaseName: tenant.databaseAlias,
      schemaVersion: 1,
      business: { coreMemberId: member.sub, name: organization.name, phone: organization.contact?.phone, email: organization.contact?.email, code: String(organization.code).toUpperCase() },
      member: { id: member.sub, name: member.name, email: member.email, phone: member.phone },
      membership: { id: String(membership._id), roles: membership.roles, businessRole: role },
      capabilities: [],
    };
  }
}
