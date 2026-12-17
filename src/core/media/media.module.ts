import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { CatalogModule } from '../catalog/catalog.module';
import { IdentityModule } from '../identity/identity.module';
import { PanelAccessGuard } from '../identity/presentation/http/guards/panel-access.guard';
import { MediaStorageService } from './application/media-storage.service';
import { MediaFileRecord, MediaFileSchema } from './infrastructure/persistence/media-file.schema';
import { MediaController } from './presentation/http/media.controller';

@Module({
  imports: [
    IdentityModule,
    CatalogModule,
    MongooseModule.forFeature([{ name: MediaFileRecord.name, schema: MediaFileSchema }]),
  ],
  controllers: [MediaController],
  providers: [PanelAccessGuard, MediaStorageService],
  exports: [MediaStorageService],
})
export class MediaModule {}
