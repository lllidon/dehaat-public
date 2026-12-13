import { Body, Controller, Get, Post, Put, Req, UseGuards, ForbiddenException } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { TenantRequest } from '../../common/tenant-request';
import { TenantAccessGuard } from '../auth/tenant-access.guard';
import { BusinessPermissionsGuard } from '../auth/business-permissions.guard';
import { RequirePermissions } from '../auth/access';
import { CoreIntegrationService } from '../core-integration/core-integration.service';

@ApiTags('Business / Producer Profile')
@ApiBearerAuth()
@Controller('producer-profile')
@UseGuards(TenantAccessGuard, BusinessPermissionsGuard)
export class BusinessProducerProfileController {
  constructor(private readonly core: CoreIntegrationService) {}

  private memberContext(request: TenantRequest) {
    const { authMethod, coreMemberId, coreOrganizationId } = request.actor;
    if (authMethod !== 'sso' || !coreMemberId || !coreOrganizationId || coreOrganizationId !== request.tenant.businessId) {
      throw new ForbiddenException('پروفایل تولیدکننده فقط برای عضو متصل و دارای عضویت سازمانی در دسترس است.');
    }
    return { subjectId: coreMemberId, organizationId: coreOrganizationId };
  }

  @Get()
  @RequirePermissions('producer.profile.read')
  get(@Req() request: TenantRequest) {
    const member = this.memberContext(request);
    return this.core.getProducerProfile(member.subjectId, member.organizationId);
  }

  @Put()
  @RequirePermissions('producer.profile.manage')
  save(@Req() request: TenantRequest, @Body() input: Record<string, unknown>) {
    const member = this.memberContext(request);
    return this.core.saveProducerProfile(member.subjectId, member.organizationId, input);
  }

  @Post('submit')
  @RequirePermissions('producer.profile.manage')
  submit(@Req() request: TenantRequest) {
    const member = this.memberContext(request);
    return this.core.submitProducerProfile(member.subjectId, member.organizationId);
  }
}
