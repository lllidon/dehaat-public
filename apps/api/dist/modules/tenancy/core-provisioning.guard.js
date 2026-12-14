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
exports.CoreProvisioningGuard = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const node_crypto_1 = require("node:crypto");
let CoreProvisioningGuard = class CoreProvisioningGuard {
    config;
    constructor(config) {
        this.config = config;
    }
    canActivate(context) {
        const expected = this.config.get('CORE_PROVISIONING_TOKEN') ?? '';
        if (Buffer.byteLength(expected, 'utf8') < 32)
            throw new common_1.ServiceUnavailableException('Core provisioning credentials must contain at least 32 bytes.');
        const request = context.switchToHttp().getRequest();
        const raw = request.headers['x-core-provisioning-token'];
        const supplied = Array.isArray(raw) ? raw[0] ?? '' : raw ?? '';
        const expectedBytes = Buffer.from(expected);
        const suppliedBytes = Buffer.from(supplied);
        if (expectedBytes.length !== suppliedBytes.length || !(0, node_crypto_1.timingSafeEqual)(expectedBytes, suppliedBytes)) {
            throw new common_1.UnauthorizedException('Invalid core provisioning credentials.');
        }
        return true;
    }
};
exports.CoreProvisioningGuard = CoreProvisioningGuard;
exports.CoreProvisioningGuard = CoreProvisioningGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService])
], CoreProvisioningGuard);
//# sourceMappingURL=core-provisioning.guard.js.map