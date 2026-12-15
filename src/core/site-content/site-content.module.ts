import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { IdentityModule } from '../identity/identity.module';
import { PanelAccessGuard } from '../identity/presentation/http/guards/panel-access.guard';
import {
  HomepageContentRecord, HomepageContentSchema,
} from './infrastructure/persistence/homepage-content.schema';
import {
  PanelSiteContentController, PublicSiteContentController,
} from './presentation/http/site-content.controller';

@Module({
  imports: [
    IdentityModule,
    MongooseModule.forFeature([{ name: HomepageContentRecord.name, schema: HomepageContentSchema }]),
  ],
  controllers: [PublicSiteContentController, PanelSiteContentController],
  providers: [PanelAccessGuard],
})
export class SiteContentModule {}
