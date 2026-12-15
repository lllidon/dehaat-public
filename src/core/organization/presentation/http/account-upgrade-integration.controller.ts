import { BadRequestException, Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { CoreIntegrationGuard } from '../../../../platform/http/guards/core-integration.guard';
import { AccountUpgradeService } from '../../application/account-upgrade.service';

@ApiTags('Integration / Account Upgrade Authorization')
@Controller('integration/account-upgrades')
@UseGuards(CoreIntegrationGuard)
export class AccountUpgradeIntegrationController {
  constructor(private readonly upgrades: AccountUpgradeService) {}

  @Get('producer-authorization/:organizationId')
  @ApiOperation({ summary: 'Resolve an approved producer role and its authorized product category codes for a member organization.' })
  producerAuthorization(
    @Param('organizationId') organizationId: string,
    @Query('memberId') memberId: string,
  ) {
    if (!/^[a-f\\d]{24}$/i.test(memberId ?? '')) {
      throw new BadRequestException('شناسه عضو برای بررسی مجوز تولیدکنندگی معتبر نیست.');
    }
    return this.upgrades.getProducerAuthorization(memberId, organizationId);
  }
}
