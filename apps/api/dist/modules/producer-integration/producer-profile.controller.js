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
exports.BusinessProducerProfileController = void 0;
const openapi = require("@nestjs/swagger");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const tenant_access_guard_1 = require("../auth/tenant-access.guard");
const business_permissions_guard_1 = require("../auth/business-permissions.guard");
const access_1 = require("../auth/access");
const core_integration_service_1 = require("../core-integration/core-integration.service");
let BusinessProducerProfileController = class BusinessProducerProfileController {
    core;
    constructor(core) {
        this.core = core;
    }
    memberContext(request) {
        const { authMethod, coreMemberId, coreOrganizationId } = request.actor;
        if (authMethod !== 'sso' || !coreMemberId || !coreOrganizationId || coreOrganizationId !== request.tenant.businessId) {
            throw new common_1.ForbiddenException('پروفایل تولیدکننده فقط برای عضو متصل و دارای عضویت سازمانی در دسترس است.');
        }
        return { subjectId: coreMemberId, organizationId: coreOrganizationId };
    }
    get(request) {
        const member = this.memberContext(request);
        return this.core.getProducerProfile(member.subjectId, member.organizationId);
    }
    save(request, input) {
        const member = this.memberContext(request);
        return this.core.saveProducerProfile(member.subjectId, member.organizationId, input);
    }
    submit(request) {
        const member = this.memberContext(request);
        return this.core.submitProducerProfile(member.subjectId, member.organizationId);
    }
};
exports.BusinessProducerProfileController = BusinessProducerProfileController;
__decorate([
    (0, common_1.Get)(),
    (0, access_1.RequirePermissions)('producer.profile.read'),
    openapi.ApiResponse({ status: 200, type: Object }),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], BusinessProducerProfileController.prototype, "get", null);
__decorate([
    (0, common_1.Put)(),
    (0, access_1.RequirePermissions)('producer.profile.manage'),
    openapi.ApiResponse({ status: 200, type: Object }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], BusinessProducerProfileController.prototype, "save", null);
__decorate([
    (0, common_1.Post)('submit'),
    (0, access_1.RequirePermissions)('producer.profile.manage'),
    openapi.ApiResponse({ status: 201, type: Object }),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], BusinessProducerProfileController.prototype, "submit", null);
exports.BusinessProducerProfileController = BusinessProducerProfileController = __decorate([
    (0, swagger_1.ApiTags)('Business / Producer Profile'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)('producer-profile'),
    (0, common_1.UseGuards)(tenant_access_guard_1.TenantAccessGuard, business_permissions_guard_1.BusinessPermissionsGuard),
    __metadata("design:paramtypes", [core_integration_service_1.CoreIntegrationService])
], BusinessProducerProfileController);
//# sourceMappingURL=producer-profile.controller.js.map