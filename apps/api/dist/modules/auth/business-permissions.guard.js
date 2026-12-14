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
Object.defineProperty(exports, "__esModule", { value: true });
exports.BusinessPermissionsGuard = void 0;
const common_1 = require("@nestjs/common");
const core_1 = require("@nestjs/core");
const access_1 = require("./access");
let BusinessPermissionsGuard = class BusinessPermissionsGuard {
    reflector;
    constructor(reflector) {
        this.reflector = reflector;
    }
    canActivate(context) {
        const required = this.reflector.getAllAndOverride(access_1.businessPermissionKey, [
            context.getHandler(),
            context.getClass(),
        ]) ?? [];
        if (!required.length)
            return true;
        const request = context.switchToHttp().getRequest();
        const granted = request.actor?.permissions ?? [];
        if (granted.includes('*') || required.every(permission => granted.includes(permission)))
            return true;
        throw new common_1.ForbiddenException('برای انجام این عملیات مجوز کافی ندارید.');
    }
};
exports.BusinessPermissionsGuard = BusinessPermissionsGuard;
exports.BusinessPermissionsGuard = BusinessPermissionsGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [core_1.Reflector])
], BusinessPermissionsGuard);
//# sourceMappingURL=business-permissions.guard.js.map