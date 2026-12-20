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
exports.BusinessServiceRequestsController = void 0;
const openapi = require("@nestjs/swagger");
const common_1 = require("@nestjs/common");
const swagger_1 = require("@nestjs/swagger");
const tenant_access_guard_1 = require("../auth/tenant-access.guard");
const business_permissions_guard_1 = require("../auth/business-permissions.guard");
const access_1 = require("../auth/access");
const service_request_dto_1 = require("./service-request.dto");
const service_integration_service_1 = require("./service-integration.service");
let BusinessServiceRequestsController = class BusinessServiceRequestsController {
    integration;
    constructor(integration) {
        this.integration = integration;
    }
    create(request, input) {
        return this.integration.createRequest(request.tenant, input);
    }
    acceptQuote(request, id, input) {
        return this.integration.acceptQuote(request.tenant, id, input.assignmentId);
    }
    get(request, id) {
        return this.integration.getRequest(request.tenant, id);
    }
};
exports.BusinessServiceRequestsController = BusinessServiceRequestsController;
__decorate([
    (0, common_1.Post)(),
    (0, access_1.RequirePermissions)('service.requests.create'),
    openapi.ApiResponse({ status: 201, type: Object }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, service_request_dto_1.CreateBusinessServiceRequestDto]),
    __metadata("design:returntype", void 0)
], BusinessServiceRequestsController.prototype, "create", null);
__decorate([
    (0, common_1.Post)(':id/accept-quote'),
    (0, access_1.RequirePermissions)('service.requests.create'),
    openapi.ApiResponse({ status: 201, type: Object }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, service_request_dto_1.AcceptBusinessServiceQuoteDto]),
    __metadata("design:returntype", void 0)
], BusinessServiceRequestsController.prototype, "acceptQuote", null);
__decorate([
    (0, common_1.Get)(':id'),
    (0, access_1.RequirePermissions)('service.requests.read'),
    openapi.ApiResponse({ status: 200, type: Object }),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], BusinessServiceRequestsController.prototype, "get", null);
exports.BusinessServiceRequestsController = BusinessServiceRequestsController = __decorate([
    (0, swagger_1.ApiTags)('Business / Service Requests'),
    (0, swagger_1.ApiBearerAuth)(),
    (0, common_1.Controller)('service-requests'),
    (0, common_1.UseGuards)(tenant_access_guard_1.TenantAccessGuard, business_permissions_guard_1.BusinessPermissionsGuard),
    __metadata("design:paramtypes", [service_integration_service_1.ServiceIntegrationService])
], BusinessServiceRequestsController);
//# sourceMappingURL=service-integration.controller.js.map