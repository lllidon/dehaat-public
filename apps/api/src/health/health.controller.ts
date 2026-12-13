import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

@ApiTags('System')
@Controller('health')
export class HealthController {
  @Get()
  @ApiOperation({ summary: 'Service API liveness check.' })
  health() { return { status: 'ok', service: 'dehaat-service', timestamp: new Date().toISOString() }; }
}
