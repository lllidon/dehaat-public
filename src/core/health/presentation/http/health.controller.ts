import { Controller, Get } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { HealthService } from '../../application/health.service';

@ApiTags('System / Health')
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get('live')
  @ApiOperation({ summary: 'Check whether the process is alive.' })
  @ApiOkResponse({ description: 'The API process is alive.' })
  getLiveness() {
    return this.health.getLiveness();
  }

  @Get('ready')
  @ApiOperation({ summary: 'Check whether the API can serve database-backed requests.' })
  @ApiOkResponse({ description: 'The API and database are ready.' })
  @ApiServiceUnavailableResponse({ description: 'The database is not ready.' })
  getReadiness() {
    return this.health.getReadiness();
  }
}
