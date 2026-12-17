import { Body, Controller, Get, Param, Post, Put, Query, UseGuards, BadRequestException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { IsMongoId, IsString, Length } from 'class-validator';
import { CoreIntegrationGuard } from '../../../../platform/http/guards/core-integration.guard';
import { ProducerProfileService } from '../../application/producer-profile.service';
import { UpdateProducerProfileDto } from './producer.dto';

class IntegrationProducerProfileDto extends UpdateProducerProfileDto {
  @IsMongoId() subjectId!: string;
}
class IntegrationProducerSubmitDto {
  @IsMongoId() subjectId!: string;
}

@ApiTags('Integration / Producer Profiles')
@Controller('integration/producer-profiles')
@UseGuards(CoreIntegrationGuard)
export class IntegrationProducerProfileController {
  constructor(private readonly profiles: ProducerProfileService) {}

  @Get('public-locations')
  publicLocations(@Query('organizationIds') organizationIds: string) {
    const ids = String(organizationIds ?? '').split(',').map(value => value.trim()).filter(Boolean);
    if (!ids.length || ids.length > 100 || ids.some(id => !/^[a-f\\d]{24}$/i.test(id))) {
      throw new BadRequestException('فهرست شناسه تولیدکنندگان برای دریافت موقعیت معتبر نیست.');
    }
    return this.profiles.listPublicLocations(ids);
  }

  @Get(':organizationId/authorization')
  authorization(@Param('organizationId') organizationId: string, @Query('subjectId') subjectId: string) {
    if (!subjectId || !/^[a-f\d]{24}$/i.test(subjectId)) throw new BadRequestException('شناسه عضو معتبر نیست.');
    return this.profiles.getAuthorizationForIntegration(organizationId, subjectId);
  }

  @Get(':organizationId')
  get(@Param('organizationId') organizationId: string, @Query('subjectId') subjectId: string) {
    if (!subjectId || !/^[a-f\d]{24}$/i.test(subjectId)) throw new BadRequestException('شناسه عضو معتبر نیست.');
    return this.profiles.getForIntegration(organizationId, subjectId);
  }

  @Put(':organizationId')
  save(@Param('organizationId') organizationId: string, @Body() input: IntegrationProducerProfileDto) {
    const { subjectId, ...profile } = input;
    return this.profiles.saveForIntegration(organizationId, subjectId, profile);
  }

  @Post(':organizationId/submit')
  submit(@Param('organizationId') organizationId: string, @Body() input: IntegrationProducerSubmitDto) {
    return this.profiles.submitForIntegration(organizationId, input.subjectId);
  }
}
