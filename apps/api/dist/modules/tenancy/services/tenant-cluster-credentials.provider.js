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
exports.TenantClusterCredentialsProvider = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
/**
 * Initial provider: tenant databases live on one configured MongoDB cluster.
 * A secret-manager / multi-cluster provider can replace this class later
 * without changing domain modules or TenantConnectionManager.
 */
let TenantClusterCredentialsProvider = class TenantClusterCredentialsProvider {
    config;
    constructor(config) {
        this.config = config;
    }
    async getMongoUri(clusterId) {
        const defaultClusterId = this.config.get('TENANT_DEFAULT_CLUSTER_ID', 'default');
        if (clusterId !== defaultClusterId) {
            throw new common_1.ServiceUnavailableException('Tenant cluster "' + clusterId + '" is not configured.');
        }
        const uri = this.config.get('TENANT_MONGODB_URI');
        if (!uri) {
            throw new common_1.ServiceUnavailableException('TENANT_MONGODB_URI is not configured.');
        }
        return uri;
    }
};
exports.TenantClusterCredentialsProvider = TenantClusterCredentialsProvider;
exports.TenantClusterCredentialsProvider = TenantClusterCredentialsProvider = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService])
], TenantClusterCredentialsProvider);
//# sourceMappingURL=tenant-cluster-credentials.provider.js.map