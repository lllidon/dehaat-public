import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { DirectoryEntryRecord, DirectoryEntrySchema } from './infrastructure/persistence/directory-entry.schema';

@Module({
  imports: [MongooseModule.forFeature([{ name: DirectoryEntryRecord.name, schema: DirectoryEntrySchema }])],
  exports: [MongooseModule],
})
export class DirectoryModule {}
