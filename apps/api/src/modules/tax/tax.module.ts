import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { CoreIntegrationModule } from '../core-integration/core-integration.module';
import { TenancyModule } from '../tenancy/tenancy.module';
import { TaxController } from './tax.controller';
import { TaxService } from './tax.service';

@Module({
  imports: [AuthModule, CoreIntegrationModule, TenancyModule],
  controllers: [TaxController],
  providers: [TaxService],
})
export class TaxModule {}
