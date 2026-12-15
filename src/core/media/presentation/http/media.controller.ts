import { Controller, Delete, Get, Param, Post, Query, UploadedFile, UseGuards, UseInterceptors, BadRequestException, Req } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { PanelAccessGuard, PanelRequest } from '../../../identity/presentation/http/guards/panel-access.guard';
import { RequireRoles } from '../../../identity/presentation/http/decorators/require-roles.decorator';
import { PlatformRole } from '../../../identity/domain/platform-role';
import { ParseObjectIdPipe } from '../../../../platform/http/pipes/parse-object-id.pipe';
import { MediaStorageService, UploadedMediaFile } from '../../application/media-storage.service';

@ApiTags('Panel / Media')
@ApiBearerAuth('panel-access-token')
@UseGuards(PanelAccessGuard)
@RequireRoles(PlatformRole.PLATFORM_ADMIN)
@Controller('panel/media')
export class MediaController {
  constructor(private readonly storage: MediaStorageService) {}

  @Get()
  @ApiOperation({ summary: 'List the latest uploaded media files, optionally filtered by category.' })
  list(@Query('category') category?: string) {
    return this.storage.list(category);
  }

  @Post(':category')
  @UseInterceptors(FileInterceptor('file', {
    storage: memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } })
  @ApiOperation({ summary: 'Upload a JPG, PNG or WebP image into a categorized local upload directory.' })
  async upload(
    @Param('category') category: string,
    @UploadedFile() file: UploadedMediaFile,
    @Req() request: PanelRequest,
  ) {
    if (!file) throw new BadRequestException('فایل تصویر انتخاب نشده است.');
    return this.storage.upload(category, file, request.user.userId);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete an unused media file from local storage.' })
  delete(@Param('id', ParseObjectIdPipe) id: string) {
    return this.storage.delete(id);
  }
}
