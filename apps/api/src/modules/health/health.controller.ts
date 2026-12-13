import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

@ApiTags('health')
@Controller('health')
export class HealthController {
  @Get()
  @ApiOperation({ summary: 'بررسی سلامت فرایند API کسب‌وکار' })
  getHealth(): {
    status: 'ok';
    service: string;
    timestamp: string;
  } {
    return {
      status: 'ok',
      service: 'dehaat-business-api',
      timestamp: new Date().toISOString(),
    };
  }
}
