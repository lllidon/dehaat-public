import { YearCloseService } from './year-close.service';
import { ControlReportsService } from './control-reports.service';
import { ControlReportsController } from './control-reports.controller';
import { LedgerService } from './ledger.service';
import { LedgerController } from './ledger.controller';
import { FiscalYearService } from './fiscal-year.service';
import { FiscalYearController } from './fiscal-year.controller';
import { TreasuryService } from './treasury.service';
import { TreasuryController } from './treasury.controller';
import { BankService } from './bank.service';
import { BankController } from './bank.controller';
import { Module } from '@nestjs/common';
import { CoreIntegrationModule } from '../core-integration/core-integration.module';
import { TenancyModule } from '../tenancy/tenancy.module';
import { AccountingController } from './accounting.controller';
import { AccountingService } from './accounting.service';

@Module({
  imports: [CoreIntegrationModule, TenancyModule],
  controllers: [ControlReportsController, LedgerController, FiscalYearController, AccountingController, TreasuryController, BankController],
  providers: [YearCloseService, ControlReportsService, LedgerService, FiscalYearService, AccountingService, TreasuryService, BankService],
  exports: [AccountingService, TreasuryService],
})
export class AccountingModule {}


