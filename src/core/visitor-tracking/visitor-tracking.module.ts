import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
  VisitorEventRecord,
  VisitorEventSchema,
  VisitorSessionRecord,
  VisitorSessionSchema,
} from './infrastructure/persistence/visitor-tracking.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: VisitorSessionRecord.name, schema: VisitorSessionSchema },
      { name: VisitorEventRecord.name, schema: VisitorEventSchema },
    ]),
  ],
  exports: [MongooseModule],
})
export class VisitorTrackingModule {}
