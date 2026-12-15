import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { IdentityModule } from '../identity/identity.module';
import { CatalogModule } from '../catalog/catalog.module';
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
import { OrderRecord, OrderSchema } from '../orders/infrastructure/persistence/order.schema';
import { CustomerAuthController } from './presentation/http/customer-auth.controller';
import { CustomerCartController } from './presentation/http/customer-cart.controller';
import { CustomerCartService } from './application/customer-cart.service';
import { CustomerCartRecord, CustomerCartSchema } from './infrastructure/persistence/customer-cart.schema';

@Module({
  imports: [
    IdentityModule,
    CatalogModule,
    GeographyModule,
    BranchNetworkModule,
    MongooseModule.forFeature([
      { name: CustomerRecord.name, schema: CustomerSchema },
      { name: AddressRecord.name, schema: AddressSchema },
      { name: OrderRecord.name, schema: OrderSchema },
      { name: CustomerCartRecord.name, schema: CustomerCartSchema },
    ]),
  ],
  controllers: [PanelCustomerController, AddressController, CustomerAuthController, CustomerCartController],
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
  ],
})
export class CustomerModule {}
