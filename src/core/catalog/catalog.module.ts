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
  UnitSchema,
} from './infrastructure/persistence/catalog.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: CategoryRecord.name, schema: CategorySchema },
      { name: BrandRecord.name, schema: BrandSchema },
      { name: ProductRecord.name, schema: ProductSchema },
      { name: TagRecord.name, schema: TagSchema },
      { name: UnitRecord.name, schema: UnitSchema },
      { name: UnitConversionRecord.name, schema: UnitConversionSchema },
    ]),
  ],
  exports: [MongooseModule],
})
export class CatalogModule {}
