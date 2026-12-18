import { BadRequestException, Body, Controller, Get, Header, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';
import { TenantRequest } from '../../common/tenant-request';
import { RequirePermissions } from '../auth/access';
import { BusinessPermissionsGuard } from '../auth/business-permissions.guard';
import { TenantAccessGuard } from '../auth/tenant-access.guard';
import { CoreIntegrationService } from '../core-integration/core-integration.service';

class PreferencesDto {
  @ApiProperty({ type: Boolean })
  @IsBoolean() sms!: unknown;
  @ApiProperty({ type: Boolean })
  @IsBoolean() push!: unknown;
  @ApiProperty({ type: Boolean })
  @IsBoolean() social!: unknown;
}

@ApiTags('notifications')
@ApiBearerAuth()
@Controller('notifications')
@UseGuards(TenantAccessGuard, BusinessPermissionsGuard)
@RequirePermissions('invoices.read')
export class NotificationsController {
  constructor(private readonly core: CoreIntegrationService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Req() req: TenantRequest, @Query('page') page?: string, @Query('unread') unread?: string) {
    const query = new URLSearchParams({ page: page ?? '1', unread: unread === 'true' ? 'true' : 'false' });
    return this.core.businessNotificationRequest(req.tenant.businessId, req.actor.id, '?' + query, 'GET');
  }

  @Get('preferences')
  @Header('Cache-Control', 'no-store')
  preferences(@Req() req: TenantRequest) {
    return this.core.businessNotificationRequest(req.tenant.businessId, req.actor.id, '/preferences', 'GET');
  }

  @Put('preferences')
  setPreferences(@Req() req: TenantRequest, @Body() input: PreferencesDto) {
    return this.core.businessNotificationRequest(req.tenant.businessId, req.actor.id, '/preferences', 'PUT', input);
  }

  @Post('read-all')
  readAll(@Req() req: TenantRequest) {
    return this.core.businessNotificationRequest(req.tenant.businessId, req.actor.id, '/read-all', 'POST');
  }

  @Post(':id/read')
  read(@Req() req: TenantRequest, @Param('id') id: string) {
    if (!id || id.length > 250) throw new BadRequestException('شناسه اعلان معتبر نیست.');
    return this.core.businessNotificationRequest(req.tenant.businessId, req.actor.id, '/' + encodeURIComponent(id) + '/read', 'POST');
  }
}
