"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.CatalogController = void 0;
const openapi = require("@nestjs/swagger");
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const mongoose_1 = require("mongoose");
const class_validator_1 = require("class-validator");
class CatalogActiveDto {
    isActive;
}
__decorate([
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], CatalogActiveDto.prototype, "isActive", void 0);
const common_2 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const access_1 = require("../auth/access");
const business_permissions_guard_1 = require("../auth/business-permissions.guard");
const tenant_access_guard_1 = require("../auth/tenant-access.guard");
const catalog_dto_1 = require("./catalog.dto");
const catalog_service_1 = require("./catalog.service");
const core_integration_service_1 = require("../core-integration/core-integration.service");
let CatalogController = class CatalogController {
    catalog;
    core;
    constructor(catalog, core) {
        this.catalog = catalog;
        this.core = core;
    }
    async uploadProductImage(request, file) {
        const b = file?.buffer;
        if (!b?.length)
            throw new common_2.BadRequestException('فایل تصویر لازم است.');
        const mime = b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ? 'image/png'
            : b.length >= 3 && b[0] === 255 && b[1] === 216 && b[2] === 255 ? 'image/jpeg'
                : b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' ? 'image/webp' : '';
        if (!mime)
            throw new common_2.BadRequestException('تصویر باید PNG، JPEG یا WebP باشد.');
        const db = request.tenantConnection.db;
        if (!db)
            throw new Error('Database unavailable');
        const id = new mongoose_1.Types.ObjectId();
        await db.collection('product_images').insertOne({ _id: id, mime, bytes: b, createdAt: new Date() });
        const code = request.tenant.businessCode || request.tenant.business?.code || 'LOCAL';
        return { imageUrl: '/api/storefront/' + encodeURIComponent(code) + '/product-images/' + String(id) };
    }
    setActive(request, type, id, input) {
        if (type !== 'products' && type !== 'categories')
            throw new common_2.BadRequestException('نوع کاتالوگ معتبر نیست.');
        return this.catalog.setCatalogActive(request, type, id, input.isActive);
    }
    async assertProductCreationCapability(request) {
        if (request.actor.authMethod === 'sso') {
            if (!request.actor.coreMemberId || !request.actor.coreOrganizationId)
                throw new common_2.ForbiddenException('هویت یا سازمان مرکزی عضو مشخص نیست.');
            await this.core.assertCapability(request.actor.coreMemberId, request.actor.coreOrganizationId, 'catalog.product.create');
        }
    }
    listCore(collection, page, limit, search) {
        return this.catalog.listCore(collection, Number(page) || 1, Number(limit) || 25, search);
    }
    coreProductSalesUnits(id) {
        return this.catalog.coreProductSalesUnits(id);
    }
    categories(request, page, limit, search) {
        return this.catalog.listCategories(request, Number(page) || 1, Number(limit) || 100, search);
    }
    createCategory(request, input) {
        return this.catalog.createCategory(request, input);
    }
    importCategory(request, id) {
        return this.catalog.importCoreCategory(request, id);
    }
    updateCategory(request, id, input) {
        return this.catalog.updateCategory(request, id, input);
    }
    archiveCategory(request, id) {
        return this.catalog.archiveCategory(request, id);
    }
    attributes(request) {
        return this.catalog.listAttributes(request);
    }
    createAttribute(request, input) {
        return this.catalog.createAttribute(request, input);
    }
    updateAttribute(request, id, input) {
        return this.catalog.updateAttribute(request, id, input);
    }
    archiveAttribute(request, id) {
        return this.catalog.archiveAttribute(request, id);
    }
    brands(request, page, limit, search) {
        return this.catalog.listBrands(request, Number(page) || 1, Number(limit) || 100, search);
    }
    createBrand(request, input) {
        return this.catalog.createBrand(request, input);
    }
    importBrand(request, id) {
        return this.catalog.importCoreBrand(request, id);
    }
    updateBrand(request, id, input) {
        return this.catalog.updateBrand(request, id, input);
    }
    archiveBrand(request, id) {
        return this.catalog.archiveBrand(request, id);
    }
    products(request, page, limit, search, categoryId, brandId, includeInactive) {
        return this.catalog.listProducts(request, Number(page) || 1, Number(limit) || 25, search, categoryId, brandId, includeInactive === 'true');
    }
    async createProduct(request, input) {
        await this.assertProductCreationCapability(request);
        return this.catalog.createProduct(request, input);
    }
    matchProduct(request, id, coreId, qualityCode) {
        return this.catalog.matchCoreProduct(request, id, coreId, qualityCode);
    }
    priceHistory(request, id, page, limit) {
        return this.catalog.listProductPriceHistory(request, id, Number(page) || 1, Number(limit) || 50);
    }
    updateProduct(request, id, input) {
        return this.catalog.updateProduct(request, id, input);
    }
    archiveProduct(request, id) {
        return this.catalog.archiveProduct(request, id);
    }
};
exports.CatalogController = CatalogController;
__decorate([
    (0, common_2.Post)('product-images'),
    (0, access_1.RequirePermissions)('catalog.write'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', { limits: { fileSize: 5 * 1024 * 1024, files: 1 } })),
    openapi.ApiResponse({ status: 201 }),
    __param(0, (0, common_2.Req)()),
    __param(1, (0, common_1.UploadedFile)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", Promise)
], CatalogController.prototype, "uploadProductImage", null);
__decorate([
    (0, common_2.Patch)(':type/:id/active'),
    (0, access_1.RequirePermissions)('catalog.write'),
    openapi.ApiResponse({ status: 200 }),
    __param(0, (0, common_2.Req)()),
    __param(1, (0, common_2.Param)('type')),
    __param(2, (0, common_2.Param)('id')),
    __param(3, (0, common_2.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, CatalogActiveDto]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "setActive", null);
__decorate([
    openapi.ApiQuery({ name: "page", required: false }),
    openapi.ApiQuery({ name: "limit", required: false }),
    openapi.ApiQuery({ name: "search", required: false }),
    (0, common_2.Get)('core/:collection'),
    (0, access_1.RequirePermissions)('catalog.read'),
    openapi.ApiResponse({ status: 200, type: Object }),
    __param(0, (0, common_2.Param)('collection')),
    __param(1, (0, common_2.Query)('page')),
    __param(2, (0, common_2.Query)('limit')),
    __param(3, (0, common_2.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String, String]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "listCore", null);
__decorate([
    (0, common_2.Get)('core/products/:id/sales-units'),
    (0, access_1.RequirePermissions)('catalog.read'),
    openapi.ApiResponse({ status: 200 }),
    __param(0, (0, common_2.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "coreProductSalesUnits", null);
__decorate([
    openapi.ApiQuery({ name: "page", required: false }),
    openapi.ApiQuery({ name: "limit", required: false }),
    openapi.ApiQuery({ name: "search", required: false }),
    (0, common_2.Get)('categories'),
    (0, access_1.RequirePermissions)('catalog.read'),
    openapi.ApiResponse({ status: 200 }),
    __param(0, (0, common_2.Req)()),
    __param(1, (0, common_2.Query)('page')),
    __param(2, (0, common_2.Query)('limit')),
    __param(3, (0, common_2.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, String]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "categories", null);
__decorate([
    (0, common_2.Post)('categories'),
    (0, access_1.RequirePermissions)('catalog.write'),
    openapi.ApiResponse({ status: 201, type: Object }),
    __param(0, (0, common_2.Req)()),
    __param(1, (0, common_2.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, catalog_dto_1.CategoryDto]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "createCategory", null);
__decorate([
    (0, common_2.Post)('categories/import-core/:id'),
    (0, access_1.RequirePermissions)('catalog.write'),
    openapi.ApiResponse({ status: 201, type: Object }),
    __param(0, (0, common_2.Req)()),
    __param(1, (0, common_2.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "importCategory", null);
__decorate([
    (0, common_2.Patch)('categories/:id'),
    (0, access_1.RequirePermissions)('catalog.write'),
    openapi.ApiResponse({ status: 200, type: Object }),
    __param(0, (0, common_2.Req)()),
    __param(1, (0, common_2.Param)('id')),
    __param(2, (0, common_2.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, catalog_dto_1.UpdateCategoryDto]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "updateCategory", null);
__decorate([
    (0, common_2.Delete)('categories/:id'),
    (0, access_1.RequirePermissions)('catalog.write'),
    openapi.ApiResponse({ status: 200 }),
    __param(0, (0, common_2.Req)()),
    __param(1, (0, common_2.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "archiveCategory", null);
__decorate([
    (0, common_2.Get)('attributes'),
    (0, access_1.RequirePermissions)('catalog.read'),
    openapi.ApiResponse({ status: 200, type: [Object] }),
    __param(0, (0, common_2.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "attributes", null);
__decorate([
    (0, common_2.Post)('attributes'),
    (0, access_1.RequirePermissions)('catalog.write'),
    openapi.ApiResponse({ status: 201, type: Object }),
    __param(0, (0, common_2.Req)()),
    __param(1, (0, common_2.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, catalog_dto_1.ProductAttributeDefinitionDto]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "createAttribute", null);
__decorate([
    (0, common_2.Patch)('attributes/:id'),
    (0, access_1.RequirePermissions)('catalog.write'),
    openapi.ApiResponse({ status: 200, type: Object }),
    __param(0, (0, common_2.Req)()),
    __param(1, (0, common_2.Param)('id')),
    __param(2, (0, common_2.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, catalog_dto_1.UpdateProductAttributeDefinitionDto]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "updateAttribute", null);
__decorate([
    (0, common_2.Delete)('attributes/:id'),
    (0, access_1.RequirePermissions)('catalog.write'),
    openapi.ApiResponse({ status: 200 }),
    __param(0, (0, common_2.Req)()),
    __param(1, (0, common_2.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "archiveAttribute", null);
__decorate([
    openapi.ApiQuery({ name: "page", required: false }),
    openapi.ApiQuery({ name: "limit", required: false }),
    openapi.ApiQuery({ name: "search", required: false }),
    (0, common_2.Get)('brands'),
    (0, access_1.RequirePermissions)('catalog.read'),
    openapi.ApiResponse({ status: 200 }),
    __param(0, (0, common_2.Req)()),
    __param(1, (0, common_2.Query)('page')),
    __param(2, (0, common_2.Query)('limit')),
    __param(3, (0, common_2.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, String]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "brands", null);
__decorate([
    (0, common_2.Post)('brands'),
    (0, access_1.RequirePermissions)('catalog.write'),
    openapi.ApiResponse({ status: 201, type: Object }),
    __param(0, (0, common_2.Req)()),
    __param(1, (0, common_2.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, catalog_dto_1.BrandDto]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "createBrand", null);
__decorate([
    (0, common_2.Post)('brands/import-core/:id'),
    (0, access_1.RequirePermissions)('catalog.write'),
    openapi.ApiResponse({ status: 201, type: Object }),
    __param(0, (0, common_2.Req)()),
    __param(1, (0, common_2.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "importBrand", null);
__decorate([
    (0, common_2.Patch)('brands/:id'),
    (0, access_1.RequirePermissions)('catalog.write'),
    openapi.ApiResponse({ status: 200, type: Object }),
    __param(0, (0, common_2.Req)()),
    __param(1, (0, common_2.Param)('id')),
    __param(2, (0, common_2.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, catalog_dto_1.UpdateBrandDto]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "updateBrand", null);
__decorate([
    (0, common_2.Delete)('brands/:id'),
    (0, access_1.RequirePermissions)('catalog.write'),
    openapi.ApiResponse({ status: 200 }),
    __param(0, (0, common_2.Req)()),
    __param(1, (0, common_2.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "archiveBrand", null);
__decorate([
    openapi.ApiQuery({ name: "page", required: false }),
    openapi.ApiQuery({ name: "limit", required: false }),
    openapi.ApiQuery({ name: "search", required: false }),
    openapi.ApiQuery({ name: "categoryId", required: false }),
    openapi.ApiQuery({ name: "brandId", required: false }),
    openapi.ApiQuery({ name: "includeInactive", required: false }),
    (0, common_2.Get)('products'),
    (0, access_1.RequirePermissions)('catalog.read'),
    openapi.ApiResponse({ status: 200 }),
    __param(0, (0, common_2.Req)()),
    __param(1, (0, common_2.Query)('page')),
    __param(2, (0, common_2.Query)('limit')),
    __param(3, (0, common_2.Query)('search')),
    __param(4, (0, common_2.Query)('categoryId')),
    __param(5, (0, common_2.Query)('brandId')),
    __param(6, (0, common_2.Query)('includeInactive')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, String, String, String, String]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "products", null);
__decorate([
    (0, common_2.Post)('products'),
    (0, access_1.RequirePermissions)('catalog.write'),
    openapi.ApiResponse({ status: 201, type: Object }),
    __param(0, (0, common_2.Req)()),
    __param(1, (0, common_2.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, catalog_dto_1.ProductDto]),
    __metadata("design:returntype", Promise)
], CatalogController.prototype, "createProduct", null);
__decorate([
    (0, common_2.Post)('products/:id/match-core/:coreId'),
    (0, access_1.RequirePermissions)('catalog.write'),
    openapi.ApiResponse({ status: 201, type: Object }),
    __param(0, (0, common_2.Req)()),
    __param(1, (0, common_2.Param)('id')),
    __param(2, (0, common_2.Param)('coreId')),
    __param(3, (0, common_2.Body)('qualityCode')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, String]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "matchProduct", null);
__decorate([
    openapi.ApiQuery({ name: "page", required: false }),
    openapi.ApiQuery({ name: "limit", required: false }),
    (0, common_2.Get)('products/:id/price-history'),
    (0, access_1.RequirePermissions)('catalog.read'),
    openapi.ApiResponse({ status: 200 }),
    __param(0, (0, common_2.Req)()),
    __param(1, (0, common_2.Param)('id')),
    __param(2, (0, common_2.Query)('page')),
    __param(3, (0, common_2.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, String]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "priceHistory", null);
__decorate([
    (0, common_2.Patch)('products/:id'),
    (0, access_1.RequirePermissions)('catalog.write'),
    openapi.ApiResponse({ status: 200, type: Object }),
    __param(0, (0, common_2.Req)()),
    __param(1, (0, common_2.Param)('id')),
    __param(2, (0, common_2.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, catalog_dto_1.UpdateProductDto]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "updateProduct", null);
__decorate([
    (0, common_2.Delete)('products/:id'),
    (0, access_1.RequirePermissions)('catalog.write'),
    openapi.ApiResponse({ status: 200 }),
    __param(0, (0, common_2.Req)()),
    __param(1, (0, common_2.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], CatalogController.prototype, "archiveProduct", null);
exports.CatalogController = CatalogController = __decorate([
    (0, swagger_1.ApiTags)('business-catalog'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_2.Controller)('catalog'),
    (0, common_2.UseGuards)(tenant_access_guard_1.TenantAccessGuard, business_permissions_guard_1.BusinessPermissionsGuard),
    __metadata("design:paramtypes", [catalog_service_1.CatalogService, core_integration_service_1.CoreIntegrationService])
], CatalogController);
//# sourceMappingURL=catalog.controller.js.map