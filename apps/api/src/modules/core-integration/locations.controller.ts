import { Controller, Get, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Matches, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { CoreIntegrationService } from './core-integration.service';

class CitiesQuery {
  @IsString()
  @Matches(/^\d{1,10}$/)
  provinceCode!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 100;
}

@ApiTags('locations')
@Controller('locations')
export class CoreLocationsController {
  constructor(private readonly core: CoreIntegrationService) {}

  @Get('provinces')
  @ApiOperation({ summary: 'دریافت فهرست استان‌ها' })
  provinces() {
    return this.core.listProvinces();
  }

  @Get('cities')
  @ApiOperation({ summary: 'دریافت شهرهای یک استان' })
  cities(@Query() query: CitiesQuery) {
    return this.core.listCities(query.provinceCode, query.page, query.limit);
  }
}
