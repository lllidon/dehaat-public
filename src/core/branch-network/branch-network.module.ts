import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { IdentityModule } from '../identity/identity.module';
import { GeographyModule } from '../geography/geography.module';
import { PanelAccessGuard } from '../identity/presentation/http/guards/panel-access.guard';
import { BranchRecord, BranchSchema, ZoneRecord, ZoneSchema } from './infrastructure/persistence/branch-network.schema';
import { BranchNetworkService, BranchDirectory } from './application/branch-network.service';
import { BranchNetworkController } from './presentation/http/branch-network.controller';
import { CustomerRecord, CustomerSchema } from '../customer/infrastructure/persistence/customer.schema';

@Module({
  imports: [
    IdentityModule,
    GeographyModule,
    MongooseModule.forFeature([
      { name: ZoneRecord.name, schema: ZoneSchema },
      { name: BranchRecord.name, schema: BranchSchema },
      { name: CustomerRecord.name, schema: CustomerSchema },
    ]),
  ],
  controllers: [BranchNetworkController],
  providers: [PanelAccessGuard, BranchNetworkService, BranchDirectory],
  exports: [BranchDirectory, MongooseModule],
})
export class BranchNetworkModule {}
