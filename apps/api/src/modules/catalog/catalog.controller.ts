import { UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Types } from 'mongoose';
import { IsBoolean } from 'class-validator';
class CatalogActiveDto { @IsBoolean() isActive!: boolean; }
import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { TenantRequest } from '../../common/tenant-request';
import { RequirePermissions } from '../auth/access';
import { BusinessPermissionsGuard } from '../auth/business-permissions.guard';
import { TenantAccessGuard } from '../auth/tenant-access.guard';
import { BrandDto, CategoryDto, ProductAttributeDefinitionDto, ProductDto, UpdateBrandDto, UpdateCategoryDto, UpdateProductAttributeDefinitionDto, UpdateProductDto } from './catalog.dto';
import { CatalogService } from './catalog.service';
import { CoreIntegrationService } from '../core-integration/core-integration.service';

@ApiTags('business-catalog')
@ApiBearerAuth()
@Controller('catalog')
@UseGuards(TenantAccessGuard, BusinessPermissionsGuard)
export class CatalogController {
  constructor(private readonly catalog: CatalogService, private readonly core: CoreIntegrationService) {}

  @Post('product-images')
  @RequirePermissions('catalog.write')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } }))
  async uploadProductImage(@Req() request: TenantRequest, @UploadedFile() file: { buffer: Buffer }) {
    const b = file?.buffer;
    if (!b?.length) throw new BadRequestException('فایل تصویر لازم است.');
    const mime = b.length >= 8 && b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) ? 'image/png'
      : b.length >= 3 && b[0] === 255 && b[1] === 216 && b[2] === 255 ? 'image/jpeg'
      : b.length >= 12 && b.toString('ascii',0,4) === 'RIFF' && b.toString('ascii',8,12) === 'WEBP' ? 'image/webp' : '';
    if (!mime) throw new BadRequestException('تصویر باید PNG، JPEG یا WebP باشد.');
    const db = request.tenantConnection.db;
    if (!db) throw new Error('Database unavailable');
    const id = new Types.ObjectId();
    await db.collection('product_images').insertOne({ _id: id, mime, bytes: b, createdAt: new Date() });
    const code = request.tenant.businessCode || request.tenant.business?.code || 'LOCAL';
    return { imageUrl: '/api/storefront/' + encodeURIComponent(code) + '/product-images/' + String(id) };
  }

  @Patch(':type/:id/active')
  @RequirePermissions('catalog.write')
  setActive(@Req() request: TenantRequest, @Param('type') type: string, @Param('id') id: string, @Body() input: CatalogActiveDto) {
    if (type !== 'products' && type !== 'categories') throw new BadRequestException('نوع کاتالوگ معتبر نیست.');
    return this.catalog.setCatalogActive(request, type, id, input.isActive);
  }

  private async assertProductCreationCapability(request: TenantRequest) {
    if (request.actor.authMethod === 'sso') {
      if (!request.actor.coreMemberId || !request.actor.coreOrganizationId) throw new ForbiddenException('هویت یا سازمان مرکزی عضو مشخص نیست.');
      await this.core.assertCapability(request.actor.coreMemberId, request.actor.coreOrganizationId, 'catalog.product.create');
    }
  }

  @Get('core/:collection')
  @RequirePermissions('catalog.read')
  listCore(
    @Param('collection') collection: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
  ) {
    return this.catalog.listCore(collection, Number(page) || 1, Number(limit) || 25, search);
  }

  @Get('core/products/:id/sales-units')
  @RequirePermissions('catalog.read')
  coreProductSalesUnits(@Param('id') id: string) {
    return this.catalog.coreProductSalesUnits(id);
  }

  @Get('categories')
  @RequirePermissions('catalog.read')
  categories(@Req() request: TenantRequest, @Query('page') page?: string, @Query('limit') limit?: string, @Query('search') search?: string) {
    return this.catalog.listCategories(request, Number(page) || 1, Number(limit) || 100, search);
  }

  @Post('categories')
  @RequirePermissions('catalog.write')
  createCategory(@Req() request: TenantRequest, @Body() input: CategoryDto) {
    return this.catalog.createCategory(request, input);
  }

  @Post('categories/import-core/:id')
  @RequirePermissions('catalog.write')
  importCategory(@Req() request: TenantRequest, @Param('id') id: string) {
    return this.catalog.importCoreCategory(request, id);
  }

  @Patch('categories/:id')
  @RequirePermissions('catalog.write')
  updateCategory(@Req() request: TenantRequest, @Param('id') id: string, @Body() input: UpdateCategoryDto) {
    return this.catalog.updateCategory(request, id, input);
  }

  @Delete('categories/:id')
  @RequirePermissions('catalog.write')
  archiveCategory(@Req() request: TenantRequest, @Param('id') id: string) {
    return this.catalog.archiveCategory(request, id);
  }

  @Get('attributes')
  @RequirePermissions('catalog.read')
  attributes(@Req() request: TenantRequest) {
    return this.catalog.listAttributes(request);
  }

  @Post('attributes')
  @RequirePermissions('catalog.write')
  createAttribute(@Req() request: TenantRequest, @Body() input: ProductAttributeDefinitionDto) {
    return this.catalog.createAttribute(request, input);
  }

  @Patch('attributes/:id')
  @RequirePermissions('catalog.write')
  updateAttribute(@Req() request: TenantRequest, @Param('id') id: string, @Body() input: UpdateProductAttributeDefinitionDto) {
    return this.catalog.updateAttribute(request, id, input);
  }

  @Delete('attributes/:id')
  @RequirePermissions('catalog.write')
  archiveAttribute(@Req() request: TenantRequest, @Param('id') id: string) {
    return this.catalog.archiveAttribute(request, id);
  }

  @Get('brands')
  @RequirePermissions('catalog.read')
  brands(@Req() request: TenantRequest, @Query('page') page?: string, @Query('limit') limit?: string, @Query('search') search?: string) {
    return this.catalog.listBrands(request, Number(page) || 1, Number(limit) || 100, search);
  }

  @Post('brands')
  @RequirePermissions('catalog.write')
  createBrand(@Req() request: TenantRequest, @Body() input: BrandDto) {
    return this.catalog.createBrand(request, input);
  }

  @Post('brands/import-core/:id')
  @RequirePermissions('catalog.write')
  importBrand(@Req() request: TenantRequest, @Param('id') id: string) {
    return this.catalog.importCoreBrand(request, id);
  }

  @Patch('brands/:id')
  @RequirePermissions('catalog.write')
  updateBrand(@Req() request: TenantRequest, @Param('id') id: string, @Body() input: UpdateBrandDto) {
    return this.catalog.updateBrand(request, id, input);
  }

  @Delete('brands/:id')
  @RequirePermissions('catalog.write')
  archiveBrand(@Req() request: TenantRequest, @Param('id') id: string) {
    return this.catalog.archiveBrand(request, id);
  }

  @Get('products')
  @RequirePermissions('catalog.read')
  products(
    @Req() request: TenantRequest,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('categoryId') categoryId?: string,
    @Query('brandId') brandId?: string,
    @Query('includeInactive') includeInactive?: string,
  ) {
    return this.catalog.listProducts(request, Number(page) || 1, Number(limit) || 25, search, categoryId, brandId, includeInactive === 'true');
  }

  @Post('products')
  @RequirePermissions('catalog.write')
  async createProduct(@Req() request: TenantRequest, @Body() input: ProductDto) {
    await this.assertProductCreationCapability(request);
    return this.catalog.createProduct(request, input);
  }

  @Post('products/:id/match-core/:coreId')
  @RequirePermissions('catalog.write')
  matchProduct(@Req() request: TenantRequest, @Param('id') id: string, @Param('coreId') coreId: string, @Body('qualityCode') qualityCode: string) {
    return this.catalog.matchCoreProduct(request, id, coreId, qualityCode);
  }

  @Get('products/:id/price-history')
  @RequirePermissions('catalog.read')
  priceHistory(@Req() request: TenantRequest, @Param('id') id: string, @Query('page') page?: string, @Query('limit') limit?: string) {
    return this.catalog.listProductPriceHistory(request, id, Number(page) || 1, Number(limit) || 50);
  }

  @Patch('products/:id')
  @RequirePermissions('catalog.write')
  updateProduct(@Req() request: TenantRequest, @Param('id') id: string, @Body() input: UpdateProductDto) {
    return this.catalog.updateProduct(request, id, input);
  }

  @Delete('products/:id')
  @RequirePermissions('catalog.write')
  archiveProduct(@Req() request: TenantRequest, @Param('id') id: string) {
    return this.catalog.archiveProduct(request, id);
  }
}
