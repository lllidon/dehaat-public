import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiForbiddenResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiSecurity,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ServiceIntegrationGuard } from '../../integrations/service-integration.guard';
import { ProviderService } from '../application/provider.service';
import { ReviewProviderProfileDto } from './provider.dto';

@ApiTags('Integration / Provider Review')
@ApiSecurity('service-integration')
@Controller('integration/providers')
@UseGuards(ServiceIntegrationGuard)
export class ServiceProviderIntegrationController {
  constructor(private readonly providers: ProviderService) {}

  @Get()
  @ApiOperation({ summary: 'List provider profiles for Core platform review', description: 'Trusted server-to-server endpoint. Defaults to pending_review and returns at most 200 profiles.' })
  @ApiQuery({ name: 'status', required: false, enum: ['draft', 'pending_review', 'approved', 'rejected', 'suspended'], example: 'pending_review' })
  @ApiOkResponse({ description: 'Provider profiles returned for platform review.' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid x-service-integration-key.' })
  @ApiBadRequestResponse({ description: 'Unsupported provider profile status.' })
  list(@Query('status') status?: string) {
    return this.providers.listForIntegration(status);
  }

  @Post(':profileId/review')
  @ApiOperation({ summary: 'Apply a provider review decision from Core', description: 'Trusted server-to-server endpoint used by Core to approve or reject a pending provider profile. A note is required for rejection.' })
  @ApiParam({ name: 'profileId', description: 'MongoDB ObjectId of the provider profile.', example: '665f1a2b3c4d5e6f708192a3' })
  @ApiOkResponse({ description: 'Provider profile review decision saved.' })
  @ApiBadRequestResponse({ description: 'Invalid decision or rejection note is missing.' })
  @ApiUnauthorizedResponse({ description: 'Missing or invalid x-service-integration-key.' })
  review(@Param('profileId') id: string, @Body() input: ReviewProviderProfileDto) {
    return this.providers.reviewFromPlatform(id, input);
  }
}
