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
var TenantConnectionManager_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.TenantConnectionManager = void 0;
const common_1 = require("@nestjs/common");
const mongoose_1 = require("mongoose");
const tenant_cluster_credentials_provider_1 = require("./tenant-cluster-credentials.provider");
const DATABASE_NAME_PATTERN = /^[a-zA-Z0-9_-]{1,63}$/;
let TenantConnectionManager = TenantConnectionManager_1 = class TenantConnectionManager {
    credentials;
    logger = new common_1.Logger(TenantConnectionManager_1.name);
    clusterConnections = new Map();
    constructor(credentials) {
        this.credentials = credentials;
    }
    async getTenantConnection(descriptor) {
        this.assertValidDescriptor(descriptor);
        const cluster = await this.getClusterConnection(descriptor.clusterId);
        return cluster.useDb(descriptor.databaseName, { useCache: true });
    }
    async getClusterConnection(clusterId) {
        const existing = this.clusterConnections.get(clusterId);
        if (existing)
            return existing;
        const pending = this.openClusterConnection(clusterId);
        this.clusterConnections.set(clusterId, pending);
        try {
            return await pending;
        }
        catch (error) {
            if (this.clusterConnections.get(clusterId) === pending) {
                this.clusterConnections.delete(clusterId);
            }
            throw error;
        }
    }
    async openClusterConnection(clusterId) {
        const uri = await this.credentials.getMongoUri(clusterId);
        const connection = (0, mongoose_1.createConnection)(uri, {
            maxPoolSize: 20,
            minPoolSize: 0,
            serverSelectionTimeoutMS: 5_000,
            appName: 'dehaat-business-api',
        });
        try {
            await connection.asPromise();
            this.logger.log('Connected to tenant MongoDB cluster "' + clusterId + '".');
            return connection;
        }
        catch (error) {
            await connection.close().catch(() => undefined);
            throw new common_1.ServiceUnavailableException('Could not connect to tenant MongoDB cluster "' + clusterId + '".', { cause: error });
        }
    }
    assertValidDescriptor(descriptor) {
        if (!descriptor.tenantId ||
            !descriptor.businessId ||
            !descriptor.clusterId ||
            !DATABASE_NAME_PATTERN.test(descriptor.databaseName)) {
            throw new common_1.ServiceUnavailableException('Invalid or incomplete tenant database descriptor.');
        }
    }
    async onModuleDestroy() {
        const results = await Promise.allSettled([...this.clusterConnections.values()]);
        await Promise.all(results
            .filter((result) => result.status === 'fulfilled')
            .map((result) => result.value.close()));
    }
};
exports.TenantConnectionManager = TenantConnectionManager;
exports.TenantConnectionManager = TenantConnectionManager = TenantConnectionManager_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [tenant_cluster_credentials_provider_1.TenantClusterCredentialsProvider])
], TenantConnectionManager);
//# sourceMappingURL=tenant-connection.manager.js.map