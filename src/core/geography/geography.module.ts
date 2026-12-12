import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { GeographyController } from './geography.controller';
import {
  CityRecord,
  CitySchema,
  ProvinceRecord,
  ProvinceSchema,
} from './infrastructure/persistence/geography.schema';

@Module({
  controllers: [GeographyController],
  imports: [
    MongooseModule.forFeature([
      { name: ProvinceRecord.name, schema: ProvinceSchema },
      { name: CityRecord.name, schema: CitySchema },
    ]),
  ],
  exports: [MongooseModule],
})
export class GeographyModule {}
