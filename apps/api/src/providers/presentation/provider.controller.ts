import { Body, Controller, Get, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { MemberAuthGuard, ServiceMemberRequest } from '../../core-identity/member-auth.guard';
import { ProviderService } from '../application/provider.service';
import { CreateServiceListingDto, ReviewProviderProfileDto, UpdateProviderProfileDto } from './provider.dto';

@ApiTags('Provider Workspace')
@ApiBearerAuth()
@Controller('providers/me')
@UseGuards(MemberAuthGuard)
export class MemberProviderController {
  constructor(private readonly providers: ProviderService) {}
  @Get() profile(@Req() request: ServiceMemberRequest) { return this.providers.getMine(request.member); }
  @Put() save(@Req() request: ServiceMemberRequest, @Body() input: UpdateProviderProfileDto) { return this.providers.saveProfile(request.member, input); }
  @Post(':profileId/submit') submit(@Req() request: ServiceMemberRequest, @Param('profileId') profileId: string) { return this.providers.submitProfile(request.member, profileId); }
  @Get('listings') listings(@Req() request: ServiceMemberRequest) { return this.providers.listListings(request.member); }
  @Post('listings') createListing(@Req() request: ServiceMemberRequest, @Body() input: CreateServiceListingDto) { return this.providers.createListing(request.member, input); }
}

@ApiTags('Service Administration')
@ApiBearerAuth()
@Controller('admin/providers')
@UseGuards(MemberAuthGuard)
export class ProviderAdminController {
  constructor(private readonly providers: ProviderService) {}
  @Get() list(@Req() request: ServiceMemberRequest, @Query('status') status?: string) { return this.providers.listForReview(request.member, status); }
  @Post(':profileId/review') review(@Req() request: ServiceMemberRequest, @Param('profileId') profileId: string, @Body() input: ReviewProviderProfileDto) {
    return this.providers.review(request.member, profileId, input);
  }
}
