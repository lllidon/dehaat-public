import { Body, Controller, Get, Header, Param, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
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
  @ApiOperation({ summary: 'List customer service qualification requests for platform review.' })
  list(@Query('status') status = 'submitted') {
    return this.upgrades.listForReview(status);
  }

  @Get('business-code-availability')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Check whether a four-letter business code can be assigned.' })
  checkBusinessCodeAvailability(@Query('code') code: string, @Query('organizationId') organizationId?: string) {
    return this.upgrades.checkBusinessCodeAvailability(code, organizationId);
  }

  @Get('documents/:id')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'View a private evidence document for an administrator.' })
  async getDocument(@Param('id', ParseObjectIdPipe) id: string, @Res() response: Response) {
    const result = await this.upgrades.getEvidence(id);
    response.setHeader('Content-Type', result.file.metadata?.mimeType || 'application/octet-stream');
    response.setHeader('Content-Disposition', "inline; filename*=UTF-8''" + encodeURIComponent(String(result.file.metadata?.originalName ?? result.file.filename)));
    response.setHeader('X-Content-Type-Options', 'nosniff');
    result.stream.on('error', () => { if (!response.headersSent) response.status(404).end(); });
    result.stream.pipe(response);
  }

  @Post(':id/review')
  @ApiOperation({ summary: 'Approve, reject or request amendments to a service qualification application.' })
  review(@Param('id', ParseObjectIdPipe) id: string, @Body() input: ReviewAccountUpgradeDto, @Req() request: PanelRequest) {
    return this.upgrades.review(id, request.user.userId, input.decision, input.reviewNote, input.businessCode);
  }
}
