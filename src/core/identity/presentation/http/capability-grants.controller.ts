import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Model, Types } from 'mongoose';
import { PlatformRole } from '../../domain/platform-role';
import { CapabilityGrantRecord } from '../../infrastructure/persistence/member-identity.schema';
import { PanelAccessGuard, PanelRequest } from './guards/panel-access.guard';
import { RequireRoles } from './decorators/require-roles.decorator';
import { RequireAccess } from './guards/require-access.decorator';
import { CreateCapabilityGrantDto } from './dto/member-identity.dto';

@ApiTags('Panel / Capability Grants')
@ApiBearerAuth('panel-access-token')
@Controller('panel/capability-grants')
@UseGuards(PanelAccessGuard)
@RequireRoles(PlatformRole.PLATFORM_ADMIN)
export class CapabilityGrantsController {
  constructor(@InjectModel(CapabilityGrantRecord.name) private readonly grants: Model<CapabilityGrantRecord>) {}

  @Get()
  @RequireAccess('capability.grant.read')
  list() { return this.grants.find().sort({ createdAt: -1 }).limit(1000).lean().exec(); }

  @Post()
  @RequireAccess('capability.grant.manage')
  async create(@Body() input: CreateCapabilityGrantDto, @Req() request: PanelRequest) {
    return this.grants.create({
      subjectId: new Types.ObjectId(input.subjectId),
      organizationId: input.organizationId ? new Types.ObjectId(input.organizationId) : null,
      capability: input.capability,
      scopeType: input.scopeType,
      scopeId: input.scopeId,
      reason: input.reason,
      validUntil: input.validUntil ? new Date(input.validUntil) : null,
      grantedBy: new Types.ObjectId(request.user.userId),
      status: 'active',
      validFrom: new Date(),
    });
  }

  @Post(':id/revoke')
  @RequireAccess('capability.grant.manage')
  async revoke(@Param('id') id: string, @Req() request: PanelRequest) {
    const grant = await this.grants.findOneAndUpdate({ _id: id, status: 'active' }, {
      $set: { status: 'revoked', revokedAt: new Date(), revokedBy: new Types.ObjectId(request.user.userId) },
    }, { returnDocument: 'after' }).lean().exec();
    return { success: Boolean(grant), grant };
  }
}

