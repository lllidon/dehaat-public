import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { PanelAccessGuard, PanelRequest } from '../identity/presentation/http/guards/panel-access.guard';
import { RequireRoles } from '../identity/presentation/http/decorators/require-roles.decorator';
import { PlatformRole } from '../identity/domain/platform-role';
import { ServiceProviderReviewService } from './service-provider-review.service';

class ServiceProviderReviewDto {
  @IsIn(['approved', 'rejected']) decision!: 'approved' | 'rejected';
  @IsOptional() @IsString() @MaxLength(1200) note?: string;
}

@ApiTags('Panel / Service Providers')
@ApiBearerAuth('panel-access-token')
@Controller('panel/service-providers')
@UseGuards(PanelAccessGuard)
@RequireRoles(PlatformRole.PLATFORM_ADMIN)
export class ServiceProviderReviewController {
  constructor(private readonly service: ServiceProviderReviewService) {}
  @Get()
  list(@Query('status') status?: string) { return this.service.list(status); }
  @Post(':id/review')
  review(@Param('id') id: string, @Body() input: ServiceProviderReviewDto, @Req() request: PanelRequest) {
    return this.service.review(id, input.decision, input.note);
  }
}
