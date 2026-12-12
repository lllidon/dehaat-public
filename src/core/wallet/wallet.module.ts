import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { IdentityModule } from '../identity/identity.module';
import { PanelAccessGuard } from '../identity/presentation/http/guards/panel-access.guard';
import { CoreIntegrationGuard } from '../../platform/http/guards/core-integration.guard';
import { WalletService } from './wallet.service';
import { PanelWalletController, WalletIntegrationController } from './presentation/http/wallet.controller';
import { WalletAuditEventRecord, WalletAuditEventSchema, WalletCurrencyRecord, WalletCurrencySchema, WalletDocumentCounterRecord, WalletDocumentCounterSchema, WalletExchangeRateRecord, WalletExchangeRateSchema, WalletFinancialDocumentRecord, WalletFinancialDocumentSchema, WalletLedgerAccountRecord, WalletLedgerAccountSchema, WalletOperationRecord, WalletOperationSchema, WalletRecord, WalletSchema, WalletTransactionRecord, WalletTransactionSchema, WalletWithdrawalRequestRecord, WalletWithdrawalRequestSchema } from './infrastructure/persistence/wallet.schema';
@Module({imports:[IdentityModule,MongooseModule.forFeature([{name:WalletCurrencyRecord.name,schema:WalletCurrencySchema},{name:WalletRecord.name,schema:WalletSchema},{name:WalletLedgerAccountRecord.name,schema:WalletLedgerAccountSchema},{name:WalletFinancialDocumentRecord.name,schema:WalletFinancialDocumentSchema},{name:WalletTransactionRecord.name,schema:WalletTransactionSchema},{name:WalletOperationRecord.name,schema:WalletOperationSchema},{name:WalletExchangeRateRecord.name,schema:WalletExchangeRateSchema},{name:WalletWithdrawalRequestRecord.name,schema:WalletWithdrawalRequestSchema},{name:WalletAuditEventRecord.name,schema:WalletAuditEventSchema},{name:WalletDocumentCounterRecord.name,schema:WalletDocumentCounterSchema}])],controllers:[PanelWalletController,WalletIntegrationController],providers:[WalletService,PanelAccessGuard,CoreIntegrationGuard],exports:[WalletService]})
export class WalletModule {}
