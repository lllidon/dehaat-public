import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditLogRecord, AuditLogSchema } from './infrastructure/persistence/audit-log.schema';

@Module({
  imports: [MongooseModule.forFeature([{ name: AuditLogRecord.name, schema: AuditLogSchema }])],
  exports: [MongooseModule],
})
export class AuditModule {}
