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
var MarketplaceSyncScheduler_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.MarketplaceSyncScheduler = void 0;
const common_1 = require("@nestjs/common");
const core_integration_service_1 = require("../core-integration/core-integration.service");
const tenant_connection_manager_1 = require("../tenancy/services/tenant-connection.manager");
const inventory_service_1 = require("./inventory.service");
const HOUR_MS = 60 * 60 * 1000;
let MarketplaceSyncScheduler = MarketplaceSyncScheduler_1 = class MarketplaceSyncScheduler {
    core;
    connections;
    inventory;
    logger = new common_1.Logger(MarketplaceSyncScheduler_1.name);
    timer;
    running = false;
    constructor(core, connections, inventory) {
        this.core = core;
        this.connections = connections;
        this.inventory = inventory;
    }
    onModuleInit() {
        if (!this.core.isMarketplaceSyncEnabled())
            return;
        this.scheduleNextRun();
    }
    onModuleDestroy() {
        if (this.timer)
            clearTimeout(this.timer);
    }
    scheduleNextRun() {
        const delay = HOUR_MS - (Date.now() % HOUR_MS);
        this.timer = setTimeout(() => {
            void this.run().finally(() => this.scheduleNextRun());
        }, delay);
        this.timer.unref?.();
    }
    async run() {
        if (this.running)
            return;
        this.running = true;
        let processed = 0;
        try {
            let afterId;
            do {
                const page = await this.core.listActiveBusinessTenants(afterId, 100);
                for (const tenant of page.items) {
                    try {
                        const tenantConnection = await this.connections.getTenantConnection(tenant);
                        const request = {
                            headers: {},
                            tenant,
                            tenantConnection,
                            actor: {
                                id: 'system',
                                name: 'Marketplace Sync Scheduler',
                                username: 'system',
                                role: 'system',
                                permissions: [],
                                sessionId: 'system',
                            },
                            body: undefined,
                            params: {},
                            query: {},
                        };
                        await this.inventory.ensureMarketplaceSync(request, 'scheduled', true);
                        processed += 1;
                    }
                    catch (error) {
                        this.logger.warn('Hourly marketplace sync could not run for tenant ' + tenant.businessId + ': ' +
                            (error instanceof Error ? error.message : 'Unknown error'));
                    }
                }
                afterId = page.nextCursor ?? undefined;
            } while (afterId);
            this.logger.log('Hourly marketplace sync checked ' + processed + ' active tenant(s).');
        }
        catch (error) {
            this.logger.warn('Hourly marketplace sync failed: ' +
                (error instanceof Error ? error.message : 'Unknown error'));
        }
        finally {
            this.running = false;
        }
    }
};
exports.MarketplaceSyncScheduler = MarketplaceSyncScheduler;
exports.MarketplaceSyncScheduler = MarketplaceSyncScheduler = MarketplaceSyncScheduler_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [core_integration_service_1.CoreIntegrationService,
        tenant_connection_manager_1.TenantConnectionManager,
        inventory_service_1.InventoryService])
], MarketplaceSyncScheduler);
//# sourceMappingURL=marketplace-sync.scheduler.js.map