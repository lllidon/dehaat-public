import { Module } from '@nestjs/common';
import { CustomersModule } from '../customers/customers.module';
import { CatalogModule } from '../catalog/catalog.module';
import { UnitsModule } from '../units/units.module';
import { CoreIntegrationModule } from '../core-integration/core-integration.module';
import { TenancyModule } from '../tenancy/tenancy.module';
import { DataExchangeController, DataExchangeService } from './data-exchange';

@Module({imports:[CustomersModule,CatalogModule,UnitsModule,CoreIntegrationModule,TenancyModule],
  controllers:[DataExchangeController],providers:[DataExchangeService]})
export class DataExchangeModule {}
