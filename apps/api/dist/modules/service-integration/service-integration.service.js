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
exports.ServiceIntegrationService = void 0;
const common_1 = require("@nestjs/common");
const node_crypto_1 = require("node:crypto");
const config_1 = require("@nestjs/config");
let ServiceIntegrationService = class ServiceIntegrationService {
    config;
    constructor(config) {
        this.config = config;
    }
    settings() {
        const baseUrl = this.config.get('SERVICE_API_URL')?.replace(/\/+$/, '');
        const key = this.config.get('SERVICE_INTEGRATION_API_KEY');
        if (!baseUrl || !key)
            throw new common_1.ServiceUnavailableException('اتصال به سامانه سرویس‌دهندگان پیکربندی نشده است.');
        return { baseUrl, key };
    }
    async createRequest(tenant, input) {
        const { baseUrl, key } = this.settings();
        let response;
        try {
            response = await fetch(baseUrl + '/integration/requests', {
                method: 'POST',
                headers: { 'content-type': 'application/json', 'x-service-integration-key': key },
                body: JSON.stringify({
                    ...input,
                    requesterOrganizationId: tenant.businessId,
                    sourceSystem: 'business',
                    sourceReference: input.sourceReference,
                    idempotencyKey: (0, node_crypto_1.createHash)('sha256').update(tenant.businessId + ':' + input.idempotencyKey).digest('hex'),
                }),
                signal: AbortSignal.timeout(8000),
            });
        }
        catch {
            throw new common_1.ServiceUnavailableException('سامانه سرویس‌دهندگان در دسترس نیست.');
        }
        const payload = await response.json().catch(() => ({}));
        if (response.status === 401)
            throw new common_1.UnauthorizedException('اعتبار اتصال Business به Service معتبر نیست.');
        if (!response.ok)
            throw new common_1.ServiceUnavailableException('ثبت درخواست خدمت ناموفق بود.');
        return payload;
    }
    async acceptQuote(tenant, id, assignmentId) {
        const { baseUrl, key } = this.settings();
        let response;
        try {
            response = await fetch(baseUrl + '/integration/requests/' + encodeURIComponent(id) + '/accept-quote', {
                method: 'POST',
                headers: { 'content-type': 'application/json', 'x-service-integration-key': key },
                body: JSON.stringify({ assignmentId, requesterOrganizationId: tenant.businessId }),
                signal: AbortSignal.timeout(8000),
            });
        }
        catch {
            throw new common_1.ServiceUnavailableException('سامانه سرویس‌دهندگان در دسترس نیست.');
        }
        const payload = await response.json().catch(() => ({}));
        if (response.status === 404)
            throw new common_1.NotFoundException('درخواست یا پیشنهاد قیمت پیدا نشد.');
        if (response.status === 409)
            throw new common_1.ConflictException('این پیشنهاد دیگر قابل انتخاب نیست؛ وضعیت درخواست را تازه‌سازی کنید.');
        if (response.status === 401)
            throw new common_1.UnauthorizedException('اعتبار اتصال Business به Service معتبر نیست.');
        if (!response.ok)
            throw new common_1.ServiceUnavailableException('انتخاب پیشنهاد قیمت ناموفق بود.');
        return payload;
    }
    async getRequest(tenant, id) {
        const { baseUrl, key } = this.settings();
        let response;
        try {
            const url = new URL(baseUrl + '/integration/requests/' + encodeURIComponent(id));
            url.searchParams.set('requesterOrganizationId', tenant.businessId);
            response = await fetch(url, { headers: { 'x-service-integration-key': key }, signal: AbortSignal.timeout(7000) });
        }
        catch {
            throw new common_1.ServiceUnavailableException('سامانه سرویس‌دهندگان در دسترس نیست.');
        }
        if (response.status === 404)
            throw new common_1.NotFoundException('درخواست خدمت پیدا نشد.');
        if (!response.ok)
            throw new common_1.ServiceUnavailableException('دریافت وضعیت درخواست خدمت ناموفق بود.');
        return response.json();
    }
};
exports.ServiceIntegrationService = ServiceIntegrationService;
exports.ServiceIntegrationService = ServiceIntegrationService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService])
], ServiceIntegrationService);
//# sourceMappingURL=service-integration.service.js.map