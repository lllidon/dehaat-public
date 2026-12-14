import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ParseObjectIdPipe } from '../../../../platform/http/pipes/parse-object-id.pipe';
import { PlatformRole } from '../../../identity/domain/platform-role';
import { PanelAccessGuard, PanelRequest } from '../../../identity/presentation/http/guards/panel-access.guard';
import { RequireRoles } from '../../../identity/presentation/http/decorators/require-roles.decorator';
import { AccountUpgradeService } from '../../application/account-upgrade.service';
import { ReviewAccountUpgradeDto } from './dto/account-upgrade.dto';

@ApiTags('Panel / Account Upgrade')
@ApiBearerAuth('panel-access-token')
@Controller('panel/account-upgrade-requests')
@UseGuards(PanelAccessGuard)
@RequireRoles(PlatformRole.PLATFORM_ADMIN)
export class PanelAccountUpgradeController {
  constructor(private readonly upgrades: AccountUpgradeService) {}

  @Get()
  @ApiOperation({ summary: 'List customer account upgrade requests for platform review.' })
  list(@Query('status') status = 'submitted') {
    return this.upgrades.listForReview(status);
  }

  @Post(':id/review')
  @ApiOperation({ summary: 'Approve or reject an account upgrade request and activate the corresponding platform access.' })
  review(@Param('id', ParseObjectIdPipe) id: string, @Body() input: ReviewAccountUpgradeDto, @Req() request: PanelRequest) {
    return this.upgrades.review(id, request.user.userId, input.decision, input.reviewNote);
  }
}
