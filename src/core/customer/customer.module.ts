import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { IdentityModule } from '../identity/identity.module';
import { CatalogModule } from '../catalog/catalog.module';
import { WalletModule } from '../wallet/wallet.module';
import { VisitorTrackingModule } from '../visitor-tracking/visitor-tracking.module';
import { CUSTOMER_REPOSITORY } from './application/ports/customer.repository';
import { ArchiveCustomerUseCase } from './application/use-cases/archive-customer.use-case';
import { CreateCustomerUseCase } from './application/use-cases/create-customer.use-case';
import { GetCustomerUseCase } from './application/use-cases/get-customer.use-case';
import { ListCustomersUseCase } from './application/use-cases/list-customers.use-case';
import { UpdateCustomerUseCase } from './application/use-cases/update-customer.use-case';
import { MongooseCustomerRepository } from './infrastructure/persistence/mongoose-customer.repository';
import {
  CustomerRecord,
  CustomerSchema,
} from './infrastructure/persistence/customer.schema';
import { PanelAccessGuard } from '../identity/presentation/http/guards/panel-access.guard';
import { AddressRecord, AddressSchema } from './infrastructure/persistence/address.schema';
import { AddressController } from './presentation/http/address.controller';
import { GeographyModule } from '../geography/geography.module';
import { BranchNetworkModule } from '../branch-network/branch-network.module';
import { PanelCustomerController } from './presentation/http/panel-customer.controller';
import { OrderRecord, OrderSchema, OrderMetaRecord, OrderMetaSchema, OrderItemRecord, OrderItemSchema } from '../orders/infrastructure/persistence/order.schema';
import { CustomerAuthController } from './presentation/http/customer-auth.controller';
import { CustomerProfileController } from './presentation/http/customer-profile.controller';
import { CustomerCartController } from './presentation/http/customer-cart.controller';
import { CustomerCartService } from './application/customer-cart.service';
import { CustomerCartRecord, CustomerCartSchema } from './infrastructure/persistence/customer-cart.schema';
import { CustomerWeeklyBasketRecord, CustomerWeeklyBasketSchema, CustomerWeeklyOccurrenceRecord, CustomerWeeklyOccurrenceSchema, CustomerWeeklySubscriptionRecord, CustomerWeeklySubscriptionSchema } from './infrastructure/persistence/customer-weekly-basket.schema';
import { CustomerWeeklyBasketService } from './application/customer-weekly-basket.service';
import { CustomerWeeklyBasketController } from './presentation/http/customer-weekly-basket.controller';
import { PanelWeeklyBasketController } from './presentation/http/panel-weekly-basket.controller';

@Module({
  imports: [
    IdentityModule,
    CatalogModule,
    GeographyModule,
    BranchNetworkModule,
    WalletModule,
    VisitorTrackingModule,
    MongooseModule.forFeature([
      { name: CustomerRecord.name, schema: CustomerSchema },
      { name: AddressRecord.name, schema: AddressSchema },
      { name: OrderRecord.name, schema: OrderSchema },
      { name: OrderMetaRecord.name, schema: OrderMetaSchema },
      { name: OrderItemRecord.name, schema: OrderItemSchema },
      { name: CustomerCartRecord.name, schema: CustomerCartSchema },
      { name: CustomerWeeklyBasketRecord.name, schema: CustomerWeeklyBasketSchema },
      { name: CustomerWeeklySubscriptionRecord.name, schema: CustomerWeeklySubscriptionSchema },
      { name: CustomerWeeklyOccurrenceRecord.name, schema: CustomerWeeklyOccurrenceSchema },
    ]),
  ],
  controllers: [PanelCustomerController, AddressController, CustomerAuthController, CustomerProfileController, CustomerCartController, CustomerWeeklyBasketController, PanelWeeklyBasketController],
  providers: [
    PanelAccessGuard,
    MongooseCustomerRepository,
    {
      provide: CUSTOMER_REPOSITORY,
      useExisting: MongooseCustomerRepository,
    },
    CreateCustomerUseCase,
    ListCustomersUseCase,
    GetCustomerUseCase,
    UpdateCustomerUseCase,
    ArchiveCustomerUseCase,
    CustomerCartService,
    CustomerWeeklyBasketService,
  ],
})
export class CustomerModule {}
