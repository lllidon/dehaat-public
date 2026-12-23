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
exports.BusinessProfileController = void 0;
const openapi = require("@nestjs/swagger");
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const storefront_settings_dto_1 = require("./storefront-settings.dto");
const common_2 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const access_1 = require("../auth/access");
const business_permissions_guard_1 = require("../auth/business-permissions.guard");
const tenant_access_guard_1 = require("../auth/tenant-access.guard");
const business_profile_dto_1 = require("./business-profile.dto");
const business_profile_service_1 = require("./business-profile.service");
let BusinessProfileController = class BusinessProfileController {
    profile;
    constructor(profile) {
        this.profile = profile;
    }
    uploadLogo(file) {
        const b = file?.buffer;
        if (!b?.length)
            throw new common_1.BadRequestException('فایل لوگو لازم است.');
        const mime = b.length >= 8 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ? 'image/png'
            : b.length >= 3 && b[0] === 255 && b[1] === 216 && b[2] === 255 ? 'image/jpeg'
                : b.length >= 12 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP' ? 'image/webp' : '';
        if (!mime)
            throw new common_1.BadRequestException('فرمت لوگو باید PNG، JPEG یا WebP باشد.');
        return { logoUrl: 'data:' + mime + ';base64,' + b.toString('base64') };
    }
    getStorefront(request) { return this.profile.getStorefront(request); }
    updateStorefront(request, input) { return this.profile.updateStorefront(request, input); }
    get(request) {
        return this.profile.get(request);
    }
    update(request, input) {
        return this.profile.update(request, input);
    }
};
exports.BusinessProfileController = BusinessProfileController;
__decorate([
    (0, common_1.Post)('storefront/logo'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', { limits: { fileSize: 64 * 1024, files: 1 } })),
    openapi.ApiResponse({ status: 201 }),
    __param(0, (0, common_1.UploadedFile)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], BusinessProfileController.prototype, "uploadLogo", null);
__decorate([
    (0, common_2.Get)('storefront'),
    (0, common_2.Header)('Cache-Control', 'no-store'),
    openapi.ApiResponse({ status: 200 }),
    __param(0, (0, common_2.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], BusinessProfileController.prototype, "getStorefront", null);
__decorate([
    (0, common_2.Patch)('storefront'),
    openapi.ApiResponse({ status: 200, type: require("./storefront-settings.dto").StorefrontSettingsDto }),
    __param(0, (0, common_2.Req)()),
    __param(1, (0, common_2.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, storefront_settings_dto_1.StorefrontSettingsDto]),
    __metadata("design:returntype", void 0)
], BusinessProfileController.prototype, "updateStorefront", null);
__decorate([
    (0, common_2.Get)(),
    openapi.ApiResponse({ status: 200 }),
    __param(0, (0, common_2.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], BusinessProfileController.prototype, "get", null);
__decorate([
    (0, common_2.Patch)(),
    openapi.ApiResponse({ status: 200 }),
    __param(0, (0, common_2.Req)()),
    __param(1, (0, common_2.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, business_profile_dto_1.UpdateBusinessProfileDto]),
    __metadata("design:returntype", void 0)
], BusinessProfileController.prototype, "update", null);
exports.BusinessProfileController = BusinessProfileController = __decorate([
    (0, swagger_1.ApiTags)('business-profile'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_2.Controller)('business-profile'),
    (0, common_2.UseGuards)(tenant_access_guard_1.TenantAccessGuard, business_permissions_guard_1.BusinessPermissionsGuard),
    (0, access_1.RequirePermissions)('users.manage'),
    __metadata("design:paramtypes", [business_profile_service_1.BusinessProfileService])
], BusinessProfileController);
//# sourceMappingURL=business-profile.controller.js.map