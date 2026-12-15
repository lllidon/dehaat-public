import { Body, Controller, Get, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { MemberAuthGuard, ServiceMemberRequest } from '../../core-identity/member-auth.guard';
import { ProviderService } from '../application/provider.service';
import { CreateServiceListingDto, ReviewProviderProfileDto, UpdateProviderProfileDto } from './provider.dto';

@ApiTags('Provider Workspace')
@ApiBearerAuth('bearer')
@Controller('providers/me')
@UseGuards(MemberAuthGuard)
export class MemberProviderController {
  constructor(private readonly providers: ProviderService) {}

  @Get('producer-authorization/:organizationId')
  @ApiOperation({ summary: 'Get the approved producer category codes for one organization.' })
  producerAuthorization(@Req() request: ServiceMemberRequest, @Param('organizationId') organizationId: string) {
    return this.providers.getProducerAuthorization(request.member, organizationId);
  }

  @Get('access')
  @ApiOperation({ summary: 'Get role-specific workspace access for the current member.' })
  @ApiOkResponse({ description: 'Active workspace roles and service permissions returned.' })
  access(@Req() request: ServiceMemberRequest) {
    return this.providers.getWorkspaceAccess(request.member);
  }

  @Get()
  @ApiOperation({ summary: 'Get the current member provider profiles', description: 'Returns provider profiles owned by the authenticated Core member.' })
  @ApiOkResponse({ description: 'Provider profiles returned.' })
  @ApiUnauthorizedResponse({ description: 'Missing, invalid or expired Core access token.' })
  @ApiForbiddenResponse({ description: 'The member does not have service.workspace.access.' })
  profile(@Req() request: ServiceMemberRequest) {
    return this.providers.getMine(request.member);
  }

  @Put()
  @ApiOperation({ summary: 'Create or update a provider profile draft', description: 'Creates a draft or updates an existing draft/rejected profile. Profiles already submitted for review cannot be edited.' })
  @ApiOkResponse({ description: 'Provider profile draft saved.' })
  @ApiBadRequestResponse({ description: 'Invalid profile data.' })
  @ApiConflictResponse({ description: 'The profile is already submitted or under review.' })
  @ApiForbiddenResponse({ description: 'The member lacks service.profile.manage for the selected organization.' })
  save(@Req() request: ServiceMemberRequest, @Body() input: UpdateProviderProfileDto) {
    return this.providers.saveProfile(request.member, input);
  }

  @Post(':profileId/submit')
  @ApiOperation({ summary: 'Submit a provider profile for review', description: 'Submits a complete draft after validating service types and geographic coverage.' })
  @ApiParam({ name: 'profileId', description: 'MongoDB ObjectId of the provider profile.', example: '665f1a2b3c4d5e6f708192a3' })
  @ApiOkResponse({ description: 'Provider profile submitted and moved to pending_review.' })
  @ApiBadRequestResponse({ description: 'Invalid profile identifier or incomplete service coverage.' })
  @ApiNotFoundResponse({ description: 'A draft owned by the current member was not found.' })
  @ApiForbiddenResponse({ description: 'The member lacks service.profile.manage.' })
  submit(@Req() request: ServiceMemberRequest, @Param('profileId') profileId: string) {
    return this.providers.submitProfile(request.member, profileId);
  }

  @Get('listings')
  @ApiOperation({ summary: 'List active services offered by the current provider', description: 'Only listings belonging to approved profiles owned by the authenticated member are returned.' })
  @ApiOkResponse({ description: 'Active service listings returned.' })
  listListings(@Req() request: ServiceMemberRequest) {
    return this.providers.listListings(request.member);
  }

  @Post('listings')
  @ApiOperation({ summary: 'Create a service listing', description: 'Creates an active listing under an approved provider profile owned by the current member.' })
  @ApiCreatedResponse({ description: 'Service listing created.' })
  @ApiBadRequestResponse({ description: 'Invalid listing data or missing amount for the selected pricing model.' })
  @ApiForbiddenResponse({ description: 'The profile is not owned by the member, is not approved, or the member lacks service.listing.manage.' })
  createListing(@Req() request: ServiceMemberRequest, @Body() input: CreateServiceListingDto) {
    return this.providers.createListing(request.member, input);
  }
}

@ApiTags('Administration / Providers')
@ApiBearerAuth('bearer')
@Controller('admin/providers')
@UseGuards(MemberAuthGuard)
export class ProviderAdminController {
  constructor(private readonly providers: ProviderService) {}

  @Get()
  @ApiOperation({ summary: 'List provider profiles for administrative review' })
  @ApiQuery({ name: 'status', required: false, enum: ['draft', 'pending_review', 'approved', 'rejected', 'suspended'], example: 'pending_review' })
  @ApiOkResponse({ description: 'Provider profiles matching the requested review status.' })
  @ApiForbiddenResponse({ description: 'The member lacks service.provider.review.' })
  list(@Req() request: ServiceMemberRequest, @Query('status') status?: string) {
    return this.providers.listForReview(request.member, status);
  }

  @Post(':profileId/review')
  @ApiOperation({ summary: 'Approve or reject a provider profile' })
  @ApiParam({ name: 'profileId', description: 'MongoDB ObjectId of the provider profile.', example: '665f1a2b3c4d5e6f708192a3' })
  @ApiOkResponse({ description: 'Provider profile review decision saved.' })
  @ApiBadRequestResponse({ description: 'Invalid decision or a rejection note is missing.' })
  @ApiNotFoundResponse({ description: 'A provider profile awaiting review was not found.' })
  @ApiForbiddenResponse({ description: 'The member lacks service.provider.review.' })
  review(@Req() request: ServiceMemberRequest, @Param('profileId') profileId: string, @Body() input: ReviewProviderProfileDto) {
    return this.providers.review(request.member, profileId, input);
  }
}

@ApiTags('Public / Service Listings')
@Controller('public/service-listings')
export class PublicServiceListingController {
  constructor(private readonly providers: ProviderService) {}

  @Get()
  @ApiOperation({ summary: 'List public services offered by currently approved providers' })
  @ApiQuery({ name: 'serviceCode', required: false })
  @ApiQuery({ name: 'provinceCode', required: false })
  @ApiQuery({ name: 'cityCode', required: false })
  @ApiQuery({ name: 'search', required: false })
  @ApiOkResponse({ description: 'Public service listings and provider summaries.' })
  list(
    @Query('serviceCode') serviceCode?: string,
    @Query('provinceCode') provinceCode?: string,
    @Query('cityCode') cityCode?: string,
    @Query('search') search?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.providers.listPublicListings({ serviceCode, provinceCode, cityCode, search, page: Number(page) || 1, limit: Number(limit) || 24 });
  }
}
