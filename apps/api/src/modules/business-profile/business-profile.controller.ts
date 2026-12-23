import { BadRequestException, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { StorefrontSettingsDto } from './storefront-settings.dto';
import { Body, Controller, Get, Header, Patch, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { TenantRequest } from '../../common/tenant-request';
import { RequirePermissions } from '../auth/access';
import { BusinessPermissionsGuard } from '../auth/business-permissions.guard';
import { TenantAccessGuard } from '../auth/tenant-access.guard';
import { UpdateBusinessProfileDto } from './business-profile.dto';
import { BusinessProfileService } from './business-profile.service';

@ApiTags('business-profile')
@ApiBearerAuth()
@Controller('business-profile')
@UseGuards(TenantAccessGuard, BusinessPermissionsGuard)
@RequirePermissions('users.manage')
export class BusinessProfileController {
  constructor(private readonly profile: BusinessProfileService) {}

  @Post('storefront/logo')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 64 * 1024, files: 1 } }))
  uploadLogo(@UploadedFile() file: { buffer: Buffer }) {
    const b = file?.buffer;
    if (!b?.length) throw new BadRequestException('فایل لوگو لازم است.');
    const mime = b.length >= 8 && b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) ? 'image/png'
      : b.length >= 3 && b[0] === 255 && b[1] === 216 && b[2] === 255 ? 'image/jpeg'
      : b.length >= 12 && b.toString('ascii',0,4)==='RIFF' && b.toString('ascii',8,12)==='WEBP' ? 'image/webp' : '';
    if (!mime) throw new BadRequestException('فرمت لوگو باید PNG، JPEG یا WebP باشد.');
    return { logoUrl: 'data:' + mime + ';base64,' + b.toString('base64') };
  }

  @Get('storefront')
  @Header('Cache-Control', 'no-store')
  getStorefront(@Req() request: TenantRequest) { return this.profile.getStorefront(request); }

  @Patch('storefront')
  updateStorefront(@Req() request: TenantRequest, @Body() input: StorefrontSettingsDto) { return this.profile.updateStorefront(request, input); }

  @Get()
  get(@Req() request: TenantRequest) {
    return this.profile.get(request);
  }

  @Patch()
  update(@Req() request: TenantRequest, @Body() input: UpdateBusinessProfileDto) {
    return this.profile.update(request, input);
  }
}
