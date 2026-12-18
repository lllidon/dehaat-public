import { Body, Controller, Get, Header, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CoreIntegrationGuard } from '../../platform/http/guards/core-integration.guard';
import { ParseObjectIdPipe } from '../../platform/http/pipes/parse-object-id.pipe';
import { PlatformRole } from '../identity/domain/platform-role';
import { RequireRoles } from '../identity/presentation/http/decorators/require-roles.decorator';
import { PanelAccessGuard, PanelRequest } from '../identity/presentation/http/guards/panel-access.guard';
import { NotificationPreferencesDto, NotificationService } from './notification.service';

@ApiTags('Panel / Notifications')
@ApiBearerAuth('panel-access-token')
@Controller('panel/notifications')
@UseGuards(PanelAccessGuard)
@RequireRoles(PlatformRole.PLATFORM_ADMIN)
export class AdminNotificationController {
  constructor(private readonly service: NotificationService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Req() req: PanelRequest, @Query('page') page?: string, @Query('unread') unread?: string) {
    return this.service.list('admin', req.user.userId, page, unread === 'true');
  }

  @Post('read-all')
  readAll(@Req() req: PanelRequest) {
    return this.service.markAllRead('admin', req.user.userId);
  }

  @Post(':id/read')
  read(@Req() req: PanelRequest, @Param('id') id: string) {
    return this.service.markRead('admin', req.user.userId, id);
  }
}

// Called only from Business API after its tenant and permission guards have
// derived both identities from the server-validated session, never client input.
@ApiTags('Integration / Notifications')
@Controller('integration/notifications/:organizationId/:readerId')
@UseGuards(CoreIntegrationGuard)
export class BusinessNotificationIntegrationController {
  constructor(private readonly service: NotificationService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Param('organizationId', ParseObjectIdPipe) org: string, @Param('readerId', ParseObjectIdPipe) reader: string,
    @Query('page') page?: string, @Query('unread') unread?: string) {
    return this.service.list('org:' + org.toLowerCase(), reader.toLowerCase(), page, unread === 'true');
  }

  @Get('preferences')
  @Header('Cache-Control', 'no-store')
  preferences(@Param('organizationId', ParseObjectIdPipe) org: string, @Param('readerId', ParseObjectIdPipe) reader: string) {
    return this.service.getPreferences('org:' + org.toLowerCase(), reader.toLowerCase());
  }

  @Put('preferences')
  setPreferences(@Param('organizationId', ParseObjectIdPipe) org: string, @Param('readerId', ParseObjectIdPipe) reader: string,
    @Body() input: NotificationPreferencesDto) {
    return this.service.setPreferences('org:' + org.toLowerCase(), reader.toLowerCase(), input);
  }

  @Post('read-all')
  readAll(@Param('organizationId', ParseObjectIdPipe) org: string, @Param('readerId', ParseObjectIdPipe) reader: string) {
    return this.service.markAllRead('org:' + org.toLowerCase(), reader.toLowerCase());
  }

  @Post(':id/read')
  read(@Param('organizationId', ParseObjectIdPipe) org: string, @Param('readerId', ParseObjectIdPipe) reader: string, @Param('id') id: string) {
    return this.service.markRead('org:' + org.toLowerCase(), reader.toLowerCase(), id);
  }
}
