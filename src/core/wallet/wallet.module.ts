import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { IdentityModule } from '../identity/identity.module';
import { CustomerRecord, CustomerSchema } from '../customer/infrastructure/persistence/customer.schema';
import { PanelAccessGuard } from '../identity/presentation/http/guards/panel-access.guard';
import { CoreIntegrationGuard } from '../../platform/http/guards/core-integration.guard';
import { WalletService } from './wallet.service';
import { WalletTopUpService } from './wallet-topup.service';
import { PanelWalletController, WalletIntegrationController } from './presentation/http/wallet.controller';
import { CustomerWalletController } from './presentation/http/customer-wallet.controller';
import { PanelWalletTopUpController } from './presentation/http/panel-wallet-topup.controller';
import { PanelWalletSettingsController } from './presentation/http/panel-wallet-settings.controller';
import {
  WalletAuditEventRecord, WalletAuditEventSchema,
  WalletCardTransferRequestRecord, WalletCardTransferRequestSchema,
  WalletCurrencyRecord, WalletCurrencySchema,
  WalletDocumentCounterRecord, WalletDocumentCounterSchema,
  WalletExchangeRateRecord, WalletExchangeRateSchema,
  WalletFinancialDocumentRecord, WalletFinancialDocumentSchema,
  WalletGatewayPaymentRecord, WalletGatewayPaymentSchema,
  WalletLedgerAccountRecord, WalletLedgerAccountSchema,
  WalletOperationRecord, WalletOperationSchema,
  WalletRecord, WalletSchema,
  WalletTransactionRecord, WalletTransactionSchema,
  WalletWithdrawalRequestRecord, WalletWithdrawalRequestSchema,
  WalletPaymentSettingsRecord, WalletPaymentSettingsSchema,
} from './infrastructure/persistence/wallet.schema';

@Module({
  imports: [
    IdentityModule,
    MongooseModule.forFeature([
      { name: CustomerRecord.name, schema: CustomerSchema },
      { name: WalletCurrencyRecord.name, schema: WalletCurrencySchema },
      { name: WalletRecord.name, schema: WalletSchema },
      { name: WalletLedgerAccountRecord.name, schema: WalletLedgerAccountSchema },
      { name: WalletFinancialDocumentRecord.name, schema: WalletFinancialDocumentSchema },
      { name: WalletTransactionRecord.name, schema: WalletTransactionSchema },
      { name: WalletOperationRecord.name, schema: WalletOperationSchema },
      { name: WalletExchangeRateRecord.name, schema: WalletExchangeRateSchema },
      { name: WalletWithdrawalRequestRecord.name, schema: WalletWithdrawalRequestSchema },
      { name: WalletCardTransferRequestRecord.name, schema: WalletCardTransferRequestSchema },
      { name: WalletGatewayPaymentRecord.name, schema: WalletGatewayPaymentSchema },
      { name: WalletPaymentSettingsRecord.name, schema: WalletPaymentSettingsSchema },
      { name: WalletAuditEventRecord.name, schema: WalletAuditEventSchema },
      { name: WalletDocumentCounterRecord.name, schema: WalletDocumentCounterSchema },
    ]),
  ],
  controllers: [PanelWalletSettingsController, PanelWalletTopUpController, PanelWalletController, WalletIntegrationController, CustomerWalletController],
  providers: [WalletService, WalletTopUpService, PanelAccessGuard, CoreIntegrationGuard],
  exports: [WalletService, WalletTopUpService],
})
export class WalletModule {}
