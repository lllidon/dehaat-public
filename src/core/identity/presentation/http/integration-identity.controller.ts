import { Body, Controller, Post, UseGuards, ForbiddenException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiTags } from '@nestjs/swagger';
import { Model, Types } from 'mongoose';
import { CoreIntegrationGuard } from '../../../../platform/http/guards/core-integration.guard';
import { MemberIdentityService } from '../../application/member-identity.service';
import { CapabilityGrantRecord } from '../../infrastructure/persistence/member-identity.schema';
import { IntegrationIntrospectDto, CapabilityCheckDto } from './dto/member-identity.dto';
import { OrganizationMembershipRecord, OrganizationRecord } from '../../../organization/infrastructure/persistence/organization.schema';
import { MembershipStatus, OrganizationStatus } from '../../../organization/domain/organization-status';

@ApiTags('Integration / Member Identity')
@Controller('integration/identity')
@UseGuards(CoreIntegrationGuard)
export class IntegrationIdentityController {
  constructor(
    private readonly identity: MemberIdentityService,
    @InjectModel(CapabilityGrantRecord.name) private readonly grants: Model<CapabilityGrantRecord>,
    @InjectModel(OrganizationMembershipRecord.name) private readonly memberships: Model<OrganizationMembershipRecord>,
    @InjectModel(OrganizationRecord.name) private readonly organizations: Model<OrganizationRecord>,
  ) {}

  @Post('introspect')
  async introspect(@Body() input: IntegrationIntrospectDto) {
    return this.identity.introspect(input.token, input.audience);
  }

  @Post('capabilities/check')
  async checkCapability(@Body() input: CapabilityCheckDto) {
    const now = new Date();
    if (input.organizationId) {
      const [membership, organization] = await Promise.all([
        this.memberships.findOne({ userId: input.subjectId, organizationId: input.organizationId, status: MembershipStatus.ACTIVE }).lean().exec(),
        this.organizations.findOne({ _id: input.organizationId, status: OrganizationStatus.APPROVED, archivedAt: null }).lean().exec(),
      ]);
      if (!membership || !organization) return { allowed: false };
    }
    const grant = await this.grants.findOne({
      subjectId: new Types.ObjectId(input.subjectId),
      organizationId: input.organizationId ? new Types.ObjectId(input.organizationId) : null,
      capability: input.capability,
      status: 'active',
      validFrom: { $lte: now },
      $or: [{ validUntil: null }, { validUntil: { $gt: now } }],
    }).lean().exec();
    if (!grant) return { allowed: false };
    if (grant.scopeType === 'organization' && !input.organizationId) throw new ForbiddenException('Organization scope is required.');
    return { allowed: true, capability: grant.capability, organizationId: grant.organizationId ? String(grant.organizationId) : null, validUntil: grant.validUntil ?? null };
  }
}
