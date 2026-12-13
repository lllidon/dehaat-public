import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ServiceIntegrationGuard } from '../../integrations/service-integration.guard';
import { ProviderService } from '../application/provider.service';
import { ReviewProviderProfileDto } from './provider.dto';

@ApiTags('Integration / Provider Review')
@Controller('integration/providers')
@UseGuards(ServiceIntegrationGuard)
export class ServiceProviderIntegrationController {
  constructor(private readonly providers: ProviderService) {}
  @Get()
  list(@Query('status') status?: string) { return this.providers.listForIntegration(status); }
  @Post(':profileId/review')
  review(@Param('profileId') id: string, @Body() input: ReviewProviderProfileDto) { return this.providers.reviewFromPlatform(id, input); }
}
