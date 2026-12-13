import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PanelAccessGuard, PanelRequest } from '../../../identity/presentation/http/guards/panel-access.guard';
import { MemberAccessGuard, MemberRequest } from '../../../identity/presentation/http/guards/member-access.guard';
import { RequireRoles } from '../../../identity/presentation/http/decorators/require-roles.decorator';
import { PlatformRole } from '../../../identity/domain/platform-role';
import { ProducerProfileService } from '../../application/producer-profile.service';
import { ReviewProducerProfileDto, UpdateProducerProfileDto } from './producer.dto';

@ApiTags('Member / Producer Profiles')
@ApiBearerAuth()
@Controller('identity/member/producer-profiles')
@UseGuards(MemberAccessGuard)
export class MemberProducerProfileController {
  constructor(private readonly profiles: ProducerProfileService) {}
  @Get(':organizationId') get(@Param('organizationId') id: string, @Req() request: MemberRequest) { return this.profiles.get(id, request.member); }
  @Post(':organizationId') save(@Param('organizationId') id: string, @Body() input: UpdateProducerProfileDto, @Req() request: MemberRequest) { return this.profiles.save(id, input, request.member); }
  @Post(':organizationId/submit') submit(@Param('organizationId') id: string, @Req() request: MemberRequest) { return this.profiles.submit(id, request.member); }
}

@ApiTags('Panel / Producer Review')
@ApiBearerAuth('panel-access-token')
@Controller('panel/producers')
@UseGuards(PanelAccessGuard)
@RequireRoles(PlatformRole.PLATFORM_ADMIN)
export class PanelProducerReviewController {
  constructor(private readonly profiles: ProducerProfileService) {}
  @Get() list(@Query('status') status?: string) { return this.profiles.listForReview(status); }
  @Post(':id/review') review(@Param('id') id: string, @Body() input: ReviewProducerProfileDto, @Req() request: PanelRequest) { return this.profiles.review(id, input, request.user.userId); }
}
