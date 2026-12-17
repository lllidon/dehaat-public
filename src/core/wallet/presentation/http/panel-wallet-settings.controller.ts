import { Body, Controller, Get, Header, Put, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PanelAccessGuard, PanelRequest } from '../../../identity/presentation/http/guards/panel-access.guard';
import { RequireAccess } from '../../../identity/presentation/http/guards/require-access.decorator';
import { WalletTopUpService } from '../../wallet-topup.service';
import { UpdateWalletPaymentSettingsDto } from './dto/wallet.dto';

@ApiTags('Panel / Wallet Payment Settings')
@ApiBearerAuth('panel-access-token')
@UseGuards(PanelAccessGuard)
@Controller('panel/wallets/payment-settings')
export class PanelWalletSettingsController {
  constructor(private readonly topUps: WalletTopUpService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequireAccess('wallet.manage')
  @ApiOperation({ summary: 'Read wallet funding method settings for authorized finance administrators.' })
  getSettings() {
    return this.topUps.getAdminConfig();
  }

  @Put()
  @Header('Cache-Control', 'no-store')
  @RequireAccess('wallet.manage')
  @ApiOperation({ summary: 'Update enabled wallet funding methods and card-to-card destination account.' })
  updateSettings(@Body() input: UpdateWalletPaymentSettingsDto, @Req() request: PanelRequest) {
    return this.topUps.savePaymentSettings(input, { actorType: 'user', actorId: request.user.userId });
  }
}
