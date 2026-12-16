import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PanelAccessGuard, PanelRequest } from '../../../identity/presentation/http/guards/panel-access.guard';
import { RequireRoles } from '../../../identity/presentation/http/decorators/require-roles.decorator';
import { RequireAccess } from '../../../identity/presentation/http/guards/require-access.decorator';
import { PlatformRole } from '../../../identity/domain/platform-role';
import { ParseObjectIdPipe } from '../../../../platform/http/pipes/parse-object-id.pipe';
import { CoreIntegrationGuard } from '../../../../platform/http/guards/core-integration.guard';
import { WalletService } from '../../wallet.service';
import { CreateWalletCurrencyDto, UpdateWalletCurrencyDto, CreateWalletDto, DepositDto, TransferDto, AmountDto, WalletAdjustmentDto, CreditLimitDto, WalletStatusDto, WithdrawalRequestDto, ReviewWithdrawalDto, CreateExchangeRateDto, WalletListQueryDto, DocumentListQueryDto, FxTransferDto } from './dto/wallet.dto';
import { WalletStatus } from '../../domain/wallet.enums';

@ApiTags('Panel / Wallet & Finance')
@ApiBearerAuth('panel-access-token')
@UseGuards(PanelAccessGuard)
@RequireRoles(PlatformRole.PLATFORM_ADMIN)
@Controller('panel/wallets')
export class PanelWalletController {
 constructor(private readonly service:WalletService){}
 @Get('currencies') @RequireAccess('wallet.read') @ApiOperation({summary:'List supported financial units and precision.'}) currencies(){return this.service.listCurrencies();}
 @Post('currencies') @RequireAccess('wallet.currency.manage') @ApiOperation({summary:'Create a financial unit.'}) createCurrency(@Body()b:CreateWalletCurrencyDto,@Req()r:PanelRequest){return this.service.createCurrency(b,{actorType:'user',actorId:r.user.userId});}
 @Patch('currencies/:code') @RequireAccess('wallet.currency.manage') @ApiOperation({summary:'Update financial unit metadata; precision is immutable after wallet creation.'}) updateCurrency(@Param('code')code:string,@Body()b:UpdateWalletCurrencyDto,@Req()r:PanelRequest){return this.service.updateCurrency(code,b,{actorType:'user',actorId:r.user.userId});}
 @Post('exchange-rates') @RequireAccess('wallet.currency.manage') @ApiOperation({summary:'Create a time-bounded exact rational exchange rate.'}) createRate(@Body()b:CreateExchangeRateDto,@Req()r:PanelRequest){return this.service.createExchangeRate({...b,validFrom:new Date(b.validFrom),validUntil:b.validUntil?new Date(b.validUntil):null},{actorType:'user',actorId:r.user.userId});}
 @Post() @RequireAccess('wallet.manage') @ApiOperation({summary:'Create a wallet for a customer, organization, driver or platform owner.'}) createWallet(@Body()b:CreateWalletDto,@Req()r:PanelRequest){return this.service.createWallet(b,{actorType:'user',actorId:r.user.userId});}
 @Get() @RequireAccess('wallet.read') @ApiOperation({summary:'Search wallets by owner, unit and status.'}) listWallets(@Query()q:WalletListQueryDto){return this.service.listWallets(q);}
 @Get('withdrawals') @RequireAccess('wallet.settle') @ApiOperation({summary:'List withdrawal requests for review.'}) withdrawals(@Query('status')status?:string){return this.service.listWithdrawals(status);}
 @Post('withdrawals/:id/review') @RequireAccess('wallet.settle') @ApiOperation({summary:'Mark a withdrawal paid or reject and release its reserved amount.'}) reviewWithdrawal(@Param('id',ParseObjectIdPipe)id:string,@Body()b:ReviewWithdrawalDto,@Req()r:PanelRequest){return this.service.reviewWithdrawal(id,b.decision,b.reviewNote,b.payoutReference,{actorType:'user',actorId:r.user.userId});}
 @Get('documents') @RequireAccess('wallet.document.read') @ApiOperation({summary:'Search immutable posted financial documents.'}) documents(@Query()q:DocumentListQueryDto){return this.service.listDocuments(q);}
 @Get('documents/:id') @RequireAccess('wallet.document.read') @ApiOperation({summary:'Get a financial document with all debit and credit lines.'}) document(@Param('id',ParseObjectIdPipe)id:string){return this.service.getDocument(id);}
 @Get('trial-balance') @RequireAccess('wallet.reconcile') @ApiOperation({summary:'Get ledger debit and credit totals grouped by unit and account.'}) trialBalance(){return this.service.trialBalance();}
 @Get('pending-operations') @RequireAccess('wallet.reconcile') @ApiOperation({summary:'Inspect financial operations pending recovery.'}) pending(){return this.service.pendingOperations();}
 @Get(':id/transactions') @RequireAccess('wallet.read') @ApiOperation({summary:'Get a wallet statement.'}) transactions(@Param('id',ParseObjectIdPipe)id:string,@Query('limit')limit='100'){return this.service.transactionsForWallet(id,Number(limit));}
 @Get(':id/reconciliation') @RequireAccess('wallet.reconcile') @ApiOperation({summary:'Compare wallet balance snapshots with immutable ledger postings.'}) reconcile(@Param('id',ParseObjectIdPipe)id:string){return this.service.reconcileWallet(id);}
 @Get(':id') @RequireAccess('wallet.read') @ApiOperation({summary:'Get wallet balance, reserved funds and credit availability.'}) getWallet(@Param('id',ParseObjectIdPipe)id:string){return this.service.getWallet(id);}
 @Post(':id/deposits') @RequireAccess('wallet.adjust') @ApiOperation({summary:'Post an auditable manual deposit after verifying the external receipt.'}) manualDeposit(@Param('id',ParseObjectIdPipe)id:string,@Body()b:DepositDto,@Req()r:PanelRequest){return this.service.deposit(id,b.amountMinor,b.idempotencyKey,b,{actorType:'user',actorId:r.user.userId});}
 @Post('transfers') @RequireAccess('wallet.transfer') @ApiOperation({summary:'Transfer funds between two wallets in the same unit.'}) panelTransfer(@Body()b:TransferDto,@Req()r:PanelRequest){return this.service.transfer(b,{actorType:'user',actorId:r.user.userId});}
 @Post(':id/adjustments') @RequireAccess('wallet.adjust') @ApiOperation({summary:'Post an auditable manual balance adjustment; never edits historical transactions.'}) adjust(@Param('id',ParseObjectIdPipe)id:string,@Body()b:WalletAdjustmentDto,@Req()r:PanelRequest){return this.service.adjust({...b,walletId:id},{actorType:'user',actorId:r.user.userId});}
 @Patch(':id/credit-limit') @RequireAccess('wallet.credit.manage') @ApiOperation({summary:'Set a wallet credit limit with an audit reason.'}) creditLimit(@Param('id',ParseObjectIdPipe)id:string,@Body()b:CreditLimitDto,@Req()r:PanelRequest){return this.service.setCreditLimit(id,b.creditLimitMinor,b.reason,{actorType:'user',actorId:r.user.userId});}
 @Patch(':id/status') @RequireAccess('wallet.manage') @ApiOperation({summary:'Activate, freeze or close a wallet.'}) status(@Param('id',ParseObjectIdPipe)id:string,@Body()b:WalletStatusDto,@Req()r:PanelRequest){return this.service.setStatus(id,b.status,b.reason,{actorType:'user',actorId:r.user.userId});}
}

@ApiTags('Integration / Wallet & Finance')
@UseGuards(CoreIntegrationGuard)
@Controller('integration/wallets')
export class WalletIntegrationController {
 constructor(private readonly service:WalletService){}
 @Post() @ApiOperation({summary:'Create or provision an owner wallet from a trusted commerce service.'}) createWallet(@Body()b:CreateWalletDto){return this.service.createWallet(b,{actorType:'service'});}
 @Get('owner/:ownerType/:ownerId/:currencyCode') @ApiOperation({summary:'Find a wallet by owner and financial unit.'}) findWallet(@Param('ownerType')ownerType:string,@Param('ownerId',ParseObjectIdPipe)ownerId:string,@Param('currencyCode')currencyCode:string){return this.service.findWallet(ownerType,ownerId,currencyCode);}
 @Get(':walletId/transactions') @ApiOperation({summary:'Read a wallet statement for its trusted owner service.'}) transactions(@Param('walletId',ParseObjectIdPipe)id:string,@Query('limit')limit='100'){return this.service.transactionsForWallet(id,Number(limit));}
 @Get(':walletId/withdrawals') @ApiOperation({summary:'Read withdrawal requests belonging to a trusted owner wallet.'}) withdrawals(@Param('walletId',ParseObjectIdPipe)id:string,@Query('limit')limit='100'){return this.service.withdrawalsForWallet(id,Number(limit));}
 @Get(':walletId') @ApiOperation({summary:'Read a wallet snapshot for a trusted service.'}) getWallet(@Param('walletId',ParseObjectIdPipe)id:string){return this.service.getWallet(id);}
 @Post(':walletId/deposits') @ApiOperation({summary:'Post a deposit only after the upstream payment has been confirmed.'}) deposit(@Param('walletId',ParseObjectIdPipe)id:string,@Body()b:DepositDto){return this.service.deposit(id,b.amountMinor,b.idempotencyKey,b,{actorType:'service'});}
 @Post(':walletId/reservations') @ApiOperation({summary:'Reserve available funds for an order or another business obligation.'}) reserve(@Param('walletId',ParseObjectIdPipe)id:string,@Body()b:AmountDto){return this.service.reserve({...b,walletId:id},{actorType:'service'});}
 @Post(':walletId/reservations/release') @ApiOperation({summary:'Release previously reserved funds back to available balance.'}) release(@Param('walletId',ParseObjectIdPipe)id:string,@Body()b:AmountDto){return this.service.release({...b,walletId:id},{actorType:'service'});}
 @Post(':walletId/reservations/capture') @ApiOperation({summary:'Capture reserved funds after order settlement.'}) capture(@Param('walletId',ParseObjectIdPipe)id:string,@Body()b:AmountDto){return this.service.capture({...b,walletId:id},{actorType:'service'});}
 @Post(':walletId/withdrawals') @ApiOperation({summary:'Create a withdrawal request and reserve the requested amount pending financial review.'}) withdrawal(@Param('walletId',ParseObjectIdPipe)id:string,@Body()b:WithdrawalRequestDto){return this.service.createWithdrawal({...b,walletId:id},{actorType:'service'});}
 @Post('transfers') @ApiOperation({summary:'Transfer funds between wallets using the same financial unit.'}) transfer(@Body()b:TransferDto){return this.service.transfer(b,{actorType:'service'});}
 @Post('exchange-transfers') @ApiOperation({summary:'Transfer between different units using an active rational exchange rate.'}) fxTransfer(@Body()b:FxTransferDto){return this.service.fxTransfer(b,{actorType:'service'});}
}
