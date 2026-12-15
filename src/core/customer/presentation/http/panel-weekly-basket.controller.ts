import { Controller, ForbiddenException, Get, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Types } from 'mongoose';
import { PlatformRole } from '../../../identity/domain/platform-role';
import { PanelAccessGuard, PanelRequest } from '../../../identity/presentation/http/guards/panel-access.guard';
import { RequireAccess } from '../../../identity/presentation/http/guards/require-access.decorator';
import { RequireRoles } from '../../../identity/presentation/http/decorators/require-roles.decorator';
import { CustomerWeeklyBasketService } from '../../application/customer-weekly-basket.service';

@ApiTags('Panel / Weekly Baskets')
@ApiBearerAuth('panel-access-token')
@UseGuards(PanelAccessGuard)
@RequireRoles(PlatformRole.PLATFORM_ADMIN, PlatformRole.CUSTOMER_MANAGER, PlatformRole.ZONE_MANAGER, PlatformRole.BRANCH_MANAGER, PlatformRole.BRANCH_STAFF)
@Controller('panel/weekly-baskets')
export class PanelWeeklyBasketController {
  constructor(private readonly weeklyBasket: CustomerWeeklyBasketService) {}

  @Get('subscriptions')
  @RequireAccess('customer.read')
  @ApiOperation({ summary: 'List customer weekly basket subscriptions for platform operations.' })
  @ApiOkResponse({ description: 'Paginated weekly basket subscriptions with customer and delivery details.' })
  async subscriptions(@Query() query: Record<string, string | undefined>, @Req() request: PanelRequest) {
    const global = request.user.roles.includes(PlatformRole.PLATFORM_ADMIN) || request.user.roles.includes(PlatformRole.CUSTOMER_MANAGER);
    const zoneIds = [...new Set(request.user.assignments.map(item => item.zoneId))];
    if (!global && !zoneIds.length) throw new ForbiddenException('No active zone assignment is available for this account.');
    if (query.zoneId) {
      if (!Types.ObjectId.isValid(query.zoneId)) throw new ForbiddenException('The selected zone is invalid.');
      if (!global && !zoneIds.includes(query.zoneId)) throw new ForbiddenException('The selected zone is outside your weekly basket scope.');
    }
    return this.weeklyBasket.adminList({
      page: Number(query.page) || 1,
      limit: Number(query.limit) || 20,
      status: query.status || 'active',
      search: query.search || '',
      ...(query.zoneId ? { zoneId: query.zoneId } : {}),
      ...(!global ? { zoneIds } : {}),
    });
  }
}
