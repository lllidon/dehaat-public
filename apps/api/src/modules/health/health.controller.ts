import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  @Get()
  @ApiOperation({ summary: 'Check API availability' })
  check(): { status: string; service: string; timestamp: string } {
    return {
      status: 'ok',
      service: 'dehaat-business-api',
      timestamp: new Date().toISOString(),
    };
  }
}
