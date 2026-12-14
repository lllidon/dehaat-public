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
exports.BusinessUsersController = void 0;
const openapi = require("@nestjs/swagger");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const business_permissions_guard_1 = require("../auth/business-permissions.guard");
const access_1 = require("../auth/access");
const tenant_access_guard_1 = require("../auth/tenant-access.guard");
const auth_dto_1 = require("../auth/auth.dto");
const users_service_1 = require("./users.service");
let BusinessUsersController = class BusinessUsersController {
    users;
    constructor(users) {
        this.users = users;
    }
    list(request, page, limit, search) {
        return this.users.list(request, Number(page) || 1, Number(limit) || 25, search);
    }
    create(request, input) {
        return this.users.create(request, input);
    }
    update(request, id, input) {
        return this.users.update(request, id, input);
    }
    deactivate(request, id) {
        return this.users.deactivate(request, id);
    }
};
exports.BusinessUsersController = BusinessUsersController;
__decorate([
    openapi.ApiQuery({ name: "page", required: false }),
    openapi.ApiQuery({ name: "limit", required: false }),
    openapi.ApiQuery({ name: "search", required: false }),
    (0, common_1.Get)(),
    (0, access_1.RequirePermissions)('users.manage'),
    openapi.ApiResponse({ status: 200 }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('page')),
    __param(2, (0, common_1.Query)('limit')),
    __param(3, (0, common_1.Query)('search')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, String]),
    __metadata("design:returntype", void 0)
], BusinessUsersController.prototype, "list", null);
__decorate([
    (0, common_1.Post)(),
    (0, access_1.RequirePermissions)('users.manage'),
    openapi.ApiResponse({ status: 201 }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, auth_dto_1.CreateBusinessUserDto]),
    __metadata("design:returntype", void 0)
], BusinessUsersController.prototype, "create", null);
__decorate([
    (0, common_1.Patch)(':id'),
    (0, access_1.RequirePermissions)('users.manage'),
    openapi.ApiResponse({ status: 200 }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, auth_dto_1.UpdateBusinessUserDto]),
    __metadata("design:returntype", void 0)
], BusinessUsersController.prototype, "update", null);
__decorate([
    (0, common_1.Delete)(':id'),
    (0, access_1.RequirePermissions)('users.manage'),
    openapi.ApiResponse({ status: 200 }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], BusinessUsersController.prototype, "deactivate", null);
exports.BusinessUsersController = BusinessUsersController = __decorate([
    (0, swagger_1.ApiTags)('business-users'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)('users'),
    (0, common_1.UseGuards)(tenant_access_guard_1.TenantAccessGuard, business_permissions_guard_1.BusinessPermissionsGuard),
    __metadata("design:paramtypes", [users_service_1.BusinessUsersService])
], BusinessUsersController);
//# sourceMappingURL=users.controller.js.map