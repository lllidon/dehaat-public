import { CatalogAdminController } from './presentation/http/catalog-admin.controller';
import { BusinessCatalogIntegrationController } from './presentation/http/business-catalog-integration.controller';
import { CoreIntegrationGuard } from '../../platform/http/guards/core-integration.guard';
import { PanelAccessGuard } from '../identity/presentation/http/guards/panel-access.guard';
import { IdentityModule } from '../identity/identity.module';
import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  BrandRecord,
  BrandSchema,
  CategoryRecord,
  CategorySchema,
  ProductRecord,
  ProductSchema,
  TagRecord,
  TagSchema,
  UnitConversionRecord,
  UnitConversionSchema,
  UnitRecord,
  CategoryAttributeDefinitionRecord,
  CategoryAttributeDefinitionSchema,
  UnitSchema,
} from './infrastructure/persistence/catalog.schema';

@Module({
  imports: [
    IdentityModule,
    MongooseModule.forFeature([
      { name: CategoryRecord.name, schema: CategorySchema },
      { name: BrandRecord.name, schema: BrandSchema },
      { name: ProductRecord.name, schema: ProductSchema },
      { name: TagRecord.name, schema: TagSchema },
      { name: UnitRecord.name, schema: UnitSchema },
      { name: UnitConversionRecord.name, schema: UnitConversionSchema },
      { name: CategoryAttributeDefinitionRecord.name, schema: CategoryAttributeDefinitionSchema },
    ]),
  ],
  controllers: [CatalogAdminController, BusinessCatalogIntegrationController],
  providers: [PanelAccessGuard, CoreIntegrationGuard],
  exports: [MongooseModule],
})
export class CatalogModule {}
