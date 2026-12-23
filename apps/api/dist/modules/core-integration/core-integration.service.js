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
var CoreIntegrationService_1;
Object.defineProperty(exports, "__esModule", { value: true });
exports.CoreIntegrationService = void 0;
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
let CoreIntegrationService = CoreIntegrationService_1 = class CoreIntegrationService {
    config;
    logger = new common_1.Logger(CoreIntegrationService_1.name);
    tenantCache = new Map();
    constructor(config) {
        this.config = config;
    }
    /** True when server-to-server Core integration has both required settings. */
    isConfigured() {
        const baseUrl = this.config.get('CORE_API_URL')?.trim();
        const serviceToken = this.config.get('CORE_SERVICE_TOKEN')?.trim();
        return Boolean(baseUrl && serviceToken);
    }
    isCoreIntegrationEnabled() {
        const configured = this.config.get('CORE_INTEGRATION_ENABLED');
        if (configured !== undefined)
            return configured === 'true';
        return Boolean(this.config.get('CORE_API_URL') && (this.config.get('CORE_SERVICE_TOKEN') || this.config.get('CORE_INTEGRATION_API_KEY')));
    }
    /** Background marketplace synchronization is opt-in until Core credentials are verified. */
    isMarketplaceSyncEnabled() {
        return this.config.get('MARKETPLACE_SYNC_ENABLED', 'false') === 'true' && this.isConfigured();
    }
    async resolveTenant(input = {}) {
        if (!this.isCoreIntegrationEnabled()) {
            const standaloneId = this.config.get('BUSINESS_STANDALONE_ID', '000000000000000000000001');
            if (input.businessId && input.businessId !== standaloneId)
                throw new common_1.ForbiddenException('این نمونه Business به‌صورت مستقل پیکربندی شده است.');
            if (input.businessCode || input.businessName)
                throw new common_1.BadRequestException('در حالت مستقل نیازی به انتخاب کسب‌وکار نیست.');
            return { tenantId: standaloneId, businessId: standaloneId, clusterId: this.config.get('TENANT_DEFAULT_CLUSTER_ID', 'default'), databaseName: this.config.get('BUSINESS_STANDALONE_DATABASE', 'dehaat_business_standalone'), business: { coreMemberId: 'standalone', name: this.config.get('BUSINESS_STANDALONE_NAME', 'کسب‌وکار مستقل'), code: 'LOCAL' } };
        }
        const { businessId, businessName, coreAccessToken } = input;
        const businessCode = input.businessCode?.trim().toUpperCase();
        const selectors = [businessId, businessCode, businessName].filter(Boolean);
        if (selectors.length > 1)
            throw new common_1.BadRequestException('فقط یکی از کد، شناسه یا نام کسب‌وکار را ارسال کنید.');
        if (input.businessCode && !/^(?:[A-Z]{3}|[A-Z]{4})$/.test(businessCode ?? ''))
            throw new common_1.BadRequestException('کد کسب‌وکار باید سه حرف برای شناسه‌های قدیمی یا چهار حرف انگلیسی باشد.');
        const cacheKey = businessId ? 'id:' + businessId : businessCode ? 'code:' + businessCode : undefined;
        if (cacheKey && !coreAccessToken) {
            const cached = this.tenantCache.get(cacheKey);
            if (cached && cached.expiresAt > Date.now())
                return cached.value;
        }
        const baseUrl = this.config.get('CORE_API_URL')?.replace(/\/+$/, '');
        const serviceToken = this.config.get('CORE_INTEGRATION_API_KEY');
        if (!baseUrl || !serviceToken)
            throw new common_1.ServiceUnavailableException('اتصال امن به هسته دهات پیکربندی نشده است.');
        let response;
        try {
            response = await fetch(baseUrl + '/integration/business-tenants/resolve', {
                method: 'POST',
                headers: {
                    'content-type': 'application/json',
                    'x-core-integration-key': this.config.get('CORE_INTEGRATION_API_KEY') ?? serviceToken,
                    ...(coreAccessToken ? { authorization: 'Bearer ' + coreAccessToken } : {}),
                },
                body: JSON.stringify({
                    ...(businessId ? { businessId } : {}),
                    ...(businessCode ? { businessCode } : {}),
                    ...(businessName ? { businessName } : {}),
                }),
                signal: AbortSignal.timeout(7000),
            });
        }
        catch {
            throw new common_1.ServiceUnavailableException('هسته دهات در دسترس نیست.');
        }
        if (response.status === 400)
            throw new common_1.BadRequestException('کد، شناسه یا نام کسب‌وکار معتبر نیست.');
        if (response.status === 401)
            throw new common_1.UnauthorizedException('اعتبار دسترسی کسب‌وکار تأیید نشد.');
        if (response.status === 403)
            throw new common_1.ForbiddenException('کسب‌وکار تأییدشده‌ای با این مشخصات پیدا نشد یا دسترسی آن فعال نیست.');
        if (response.status === 409)
            throw new common_1.ConflictException('برای انتخاب کسب‌وکار، کد شناسایی معتبر آن را وارد کنید.');
        if (response.status === 404)
            throw new common_1.NotFoundException('کسب‌وکار پیدا نشد.');
        if (!response.ok)
            throw new common_1.ServiceUnavailableException('دریافت اطلاعات کسب‌وکار از هسته ناموفق بود.');
        let descriptor;
        try {
            descriptor = await response.json();
        }
        catch {
            throw new common_1.ServiceUnavailableException('پاسخ هسته دهات معتبر نیست.');
        }
        const validBusinessId = /^[a-f\d]{24}$/i.test(descriptor.businessId ?? '');
        const validDatabase = /^[a-zA-Z0-9_-]{1,63}$/.test(descriptor.databaseName ?? '');
        if (!validBusinessId || descriptor.tenantId !== descriptor.businessId || !validDatabase || !descriptor.clusterId) {
            throw new common_1.ServiceUnavailableException('مشخصات دیتابیس کسب‌وکار معتبر نیست.');
        }
        if (businessId && descriptor.businessId !== businessId)
            throw new common_1.ForbiddenException('شناسه کسب‌وکار با دسترسی تأییدشده مطابقت ندارد.');
        if (businessCode && String(descriptor.businessCode ?? '').toUpperCase() !== businessCode)
            throw new common_1.ForbiddenException('کد کسب‌وکار با دسترسی تأییدشده مطابقت ندارد.');
        if (cacheKey && !coreAccessToken)
            this.tenantCache.set(cacheKey, { expiresAt: Date.now() + 15_000, value: descriptor });
        return descriptor;
    }
    async listActiveBusinessTenants(afterId, limit = 100) {
        const baseUrl = this.config.get('CORE_API_URL')?.replace(/\/+$/, '');
        const serviceToken = this.config.get('CORE_INTEGRATION_API_KEY') || this.config.get('CORE_SERVICE_TOKEN');
        if (!baseUrl || !serviceToken) {
            throw new common_1.ServiceUnavailableException('اتصال امن به فهرست کسب‌وکارهای دهات پیکربندی نشده است.');
        }
        const url = new URL(baseUrl + '/integration/business-tenants/active');
        url.searchParams.set('limit', String(Math.min(500, Math.max(1, Math.trunc(limit) || 100))));
        if (afterId)
            url.searchParams.set('afterId', afterId);
        let response;
        try {
            response = await fetch(url, {
                headers: { 'x-core-integration-key': this.config.get('CORE_INTEGRATION_API_KEY') || serviceToken },
                signal: AbortSignal.timeout(7000),
            });
        }
        catch {
            throw new common_1.ServiceUnavailableException('دریافت فهرست کسب‌وکارهای فعال از دهات ناموفق بود.');
        }
        if (!response.ok) {
            throw new common_1.ServiceUnavailableException('فهرست کسب‌وکارهای فعال دهات در دسترس نیست (HTTP ' + response.status + ').');
        }
        let payload;
        try {
            payload = await response.json();
        }
        catch {
            throw new common_1.ServiceUnavailableException('پاسخ فهرست کسب‌وکارهای دهات معتبر نیست.');
        }
        if (!Array.isArray(payload.items)) {
            throw new common_1.ServiceUnavailableException('ساختار فهرست کسب‌وکارهای دهات معتبر نیست.');
        }
        return { items: payload.items, nextCursor: payload.nextCursor ?? null };
    }
    async listProvinces() {
        return this.fetchCoreLocations('/locations/provinces');
    }
    async getCoreCity(code) {
        if (!/^\d{1,10}$/.test(code ?? '')) {
            throw new common_1.BadRequestException('کد شهر معتبر نیست.');
        }
        return this.fetchCoreLocations('/locations/cities/' + encodeURIComponent(code));
    }
    async listCities(provinceCode, page = 1, limit = 100) {
        if (!/^\d{1,10}$/.test(provinceCode ?? '')) {
            throw new common_1.BadRequestException('کد استان معتبر نیست.');
        }
        const url = this.coreLocationsUrl('/locations/cities');
        url.searchParams.set('provinceCode', provinceCode);
        url.searchParams.set('page', String(Math.max(1, Math.trunc(page) || 1)));
        url.searchParams.set('limit', String(Math.min(100, Math.max(1, Math.trunc(limit) || 100))));
        return this.fetchCoreLocations(url);
    }
    coreLocationsUrl(path) {
        const baseUrl = this.config.get('CORE_API_URL')?.replace(/\/+$/, '');
        if (!baseUrl)
            throw new common_1.ServiceUnavailableException('اتصال به فهرست موقعیت‌های دهات پیکربندی نشده است.');
        return new URL(baseUrl + path);
    }
    async fetchCoreLocations(pathOrUrl) {
        const url = pathOrUrl instanceof URL ? pathOrUrl : this.coreLocationsUrl(pathOrUrl);
        let response;
        try {
            response = await fetch(url, { signal: AbortSignal.timeout(7000) });
        }
        catch {
            throw new common_1.ServiceUnavailableException('دریافت اطلاعات استان و شهر از دهات ناموفق بود.');
        }
        if (response.status === 404)
            throw new common_1.BadRequestException('شهر انتخاب‌شده در فهرست دهات وجود ندارد.');
        if (!response.ok) {
            throw new common_1.ServiceUnavailableException('فهرست موقعیت‌های جغرافیایی دهات در دسترس نیست.');
        }
        try {
            return await response.json();
        }
        catch {
            throw new common_1.ServiceUnavailableException('پاسخ موقعیت‌های جغرافیایی دهات معتبر نیست.');
        }
    }
    async authenticateMarketplaceAccount(username, password) {
        const baseUrl = this.config.get('CORE_API_URL')?.replace(/\/+$/, '');
        if (!baseUrl)
            throw new common_1.ServiceUnavailableException('اتصال به حساب دهات پیکربندی نشده است.');
        let response;
        try {
            response = await fetch(baseUrl + '/marketplace/login', {
                method: 'POST', headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ phone: username.trim(), password }), signal: AbortSignal.timeout(7000),
            });
        }
        catch {
            throw new common_1.ServiceUnavailableException('سرویس ورود دهات در دسترس نیست.');
        }
        if (response.status === 401)
            throw new common_1.UnauthorizedException('نام کاربری یا رمز عبور دهات صحیح نیست.');
        if (response.status === 403)
            throw new common_1.ForbiddenException('دسترسی این حساب دهات فعال نیست.');
        if (response.status === 400)
            throw new common_1.UnauthorizedException('نام کاربری حساب دهات باید شماره موبایل ثبت‌شده باشد.');
        if (!response.ok)
            throw new common_1.ServiceUnavailableException('ورود به حساب دهات ناموفق بود.');
        let payload;
        try {
            payload = await response.json();
        }
        catch {
            throw new common_1.ServiceUnavailableException('پاسخ سرویس ورود دهات معتبر نیست.');
        }
        if (typeof payload.accessToken !== 'string' || !payload.accessToken)
            throw new common_1.ServiceUnavailableException('توکن نشست از دهات دریافت نشد.');
        return payload.accessToken;
    }
    async listCoreCatalog(collection, page = 1, limit = 25, search) {
        return this.requestCatalog(collection, undefined, { page, limit, search });
    }
    async getCoreCatalogItem(collection, id) {
        return this.requestCatalog(collection, id);
    }
    async syncBusinessMarketplaceOffer(input) {
        const baseUrl = this.config.get('CORE_API_URL')?.replace(/\/+$/, '');
        const serviceToken = this.config.get('CORE_SERVICE_TOKEN');
        if (!baseUrl || !serviceToken)
            throw new common_1.ServiceUnavailableException('اتصال امن به بازارگاه دهات پیکربندی نشده است.');
        let response;
        try {
            response = await fetch(baseUrl + '/internal/business-catalog/business-offers/sync', {
                method: 'POST',
                headers: { 'content-type': 'application/json', 'x-internal-service-token': serviceToken },
                body: JSON.stringify(input), signal: AbortSignal.timeout(7000),
            });
        }
        catch {
            throw new common_1.ServiceUnavailableException('همگام‌سازی موجودی با هسته دهات انجام نشد.');
        }
        let payload = {};
        try {
            payload = await response.json();
        }
        catch {
            payload = {};
        }
        const message = typeof payload.message === 'string' ? payload.message : 'همگام‌سازی محصول با بازارگاه دهات ناموفق بود.';
        if (response.status === 400)
            throw new common_1.BadRequestException(message);
        if (response.status === 403)
            throw new common_1.ForbiddenException(message);
        if (response.status === 404)
            throw new common_1.NotFoundException(message);
        if (response.status === 409)
            throw new common_1.ConflictException(message);
        if (!response.ok)
            throw new common_1.ServiceUnavailableException(message);
        return payload;
    }
    async listBusinessMarketplaceOrders(businessId) {
        if (!/^[a-f\d]{24}$/i.test(businessId ?? ''))
            throw new common_1.BadRequestException('شناسه کسب‌وکار برای دریافت سفارش‌ها معتبر نیست.');
        const baseUrl = this.config.get('CORE_API_URL')?.replace(/\/+$/, '');
        const serviceToken = this.config.get('CORE_SERVICE_TOKEN');
        if (!baseUrl || !serviceToken)
            throw new common_1.ServiceUnavailableException('اتصال امن به سفارش‌های بازارگاه دهات پیکربندی نشده است.');
        let response;
        try {
            response = await fetch(baseUrl + '/internal/business-orders/' + encodeURIComponent(businessId) + '?limit=100', {
                headers: { 'x-internal-service-token': serviceToken },
                signal: AbortSignal.timeout(12_000),
            });
        }
        catch {
            throw new common_1.ServiceUnavailableException('دریافت سفارش‌های بازارگاه دهات ناموفق بود.');
        }
        if (!response.ok) {
            const message = 'دریافت سفارش‌های بازارگاه دهات ناموفق بود.';
            if (response.status === 400)
                throw new common_1.BadRequestException(message);
            if (response.status === 401)
                throw new common_1.UnauthorizedException(message);
            if (response.status === 403)
                throw new common_1.ForbiddenException(message);
            if (response.status === 404)
                throw new common_1.NotFoundException(message);
            if (response.status === 409)
                throw new common_1.ConflictException(message);
            throw new common_1.ServiceUnavailableException(message);
        }
        let payload;
        try {
            payload = await response.json();
        }
        catch {
            throw new common_1.ServiceUnavailableException('پاسخ سفارش‌های بازارگاه دهات معتبر نیست.');
        }
        if (!Array.isArray(payload.items))
            throw new common_1.ServiceUnavailableException('ساختار سفارش‌های بازارگاه دهات معتبر نیست.');
        return payload.items;
    }
    async sellerOrderRequest(businessId, suffix = '', body) {
        if (!/^[a-f\d]{24}$/i.test(businessId))
            throw new common_1.BadRequestException('شناسه کسب‌وکار معتبر نیست.');
        const baseUrl = this.config.get('CORE_API_URL')?.replace(/\/+$/, '');
        const key = this.config.get('CORE_INTEGRATION_API_KEY');
        if (!baseUrl || !key)
            throw new common_1.ServiceUnavailableException('اتصال سفارش‌های دهات پیکربندی نشده است.');
        let response;
        try {
            response = await fetch(baseUrl + '/integration/orders/seller/' + encodeURIComponent(businessId) + suffix, {
                method: body ? 'POST' : 'GET',
                headers: { 'x-core-integration-key': key, ...(body ? { 'content-type': 'application/json' } : {}) },
                ...(body ? { body: JSON.stringify(body) } : {}),
                signal: AbortSignal.timeout(12000), cache: 'no-store',
            });
        }
        catch {
            throw new common_1.ServiceUnavailableException('ارتباط با سفارش‌های دهات برقرار نشد.');
        }
        const payload = await response.json().catch(() => ({}));
        if (response.status === 400)
            throw new common_1.BadRequestException(payload?.message ?? 'درخواست سفارش معتبر نیست.');
        if (response.status === 401)
            throw new common_1.UnauthorizedException('اتصال امن سفارش‌های دهات تأیید نشد.');
        if (response.status === 403)
            throw new common_1.ForbiddenException(payload?.message ?? 'دسترسی سفارش مجاز نیست.');
        if (response.status === 404)
            throw new common_1.NotFoundException(payload?.message ?? 'سفارش پیدا نشد.');
        if (response.status === 409)
            throw new common_1.ConflictException(payload?.message ?? 'وضعیت سفارش تغییر کرده است.');
        if (!response.ok)
            throw new common_1.ServiceUnavailableException(payload?.message ?? 'دریافت سفارش ناموفق بود.');
        return payload;
    }
    listCoreSellerOrders(businessId, skip = 0, limit = 100) {
        return this.sellerOrderRequest(businessId, '?limit=' + limit + '&skip=' + skip);
    }
    getCoreSellerOrder(businessId, orderCode) {
        return this.sellerOrderRequest(businessId, '/' + encodeURIComponent(orderCode));
    }
    /** Read the organization's actual Core wallet and its posted transactions. */
    async getBusinessWalletStatement(businessId, page = 1, limit = 50) {
        if (!/^[a-f\d]{24}$/i.test(businessId))
            throw new common_1.BadRequestException('شناسه کسب‌وکار معتبر نیست.');
        const baseUrl = this.config.get('CORE_API_URL')?.replace(/\/+$/, '');
        const key = this.config.get('CORE_INTEGRATION_API_KEY');
        if (!baseUrl || !key)
            throw new common_1.ServiceUnavailableException('اتصال کیف پول دهات پیکربندی نشده است.');
        const read = async (path) => {
            try {
                return await fetch(baseUrl + '/integration/wallets/' + path, {
                    headers: { 'x-core-integration-key': key }, cache: 'no-store', signal: AbortSignal.timeout(10000),
                });
            }
            catch {
                throw new common_1.ServiceUnavailableException('دریافت گردش کیف پول از دهات انجام نشد.');
            }
        };
        const response = await read('owner/organization/' + encodeURIComponent(businessId) + '/IRR');
        const wallet = await response.json().catch(() => null);
        if (response.status === 404 && wallet?.message === 'Wallet not found.')
            return { wallet: null, items: [], page: 1, hasMore: false };
        if (!response.ok || !wallet?._id)
            throw new common_1.ServiceUnavailableException('دریافت کیف پول کسب‌وکار ناموفق بود.');
        const safePage = Math.max(1, Math.min(100000, Math.trunc(page) || 1));
        const safeLimit = Math.max(1, Math.min(100, Math.trunc(limit) || 50));
        const statement = await read(encodeURIComponent(String(wallet._id)) + '/transactions?limit=' + (safeLimit + 1) + '&skip=' + ((safePage - 1) * safeLimit));
        const rows = await statement.json().catch(() => null);
        if (!statement.ok || !Array.isArray(rows))
            throw new common_1.ServiceUnavailableException('دریافت گردش کیف پول ناموفق بود.');
        return {
            wallet: { currencyCode: wallet.currencyCode, status: wallet.status, availableMinor: wallet.availableMinor,
                reservedMinor: wallet.reservedMinor, creditLimitMinor: wallet.creditLimitMinor, creditAvailableMinor: wallet.creditAvailableMinor },
            items: rows.slice(0, safeLimit).map(row => ({
                id: String(row._id), transactionType: row.transactionType, direction: row.direction, amountMinor: row.amountMinor,
                currencyCode: row.currencyCode, occurredAt: row.occurredAt, description: row.description,
                referenceId: row.referenceId, availableAfterMinor: row.availableAfterMinor,
            })),
            page: safePage, hasMore: rows.length > safeLimit,
        };
    }
    updateCoreSellerOrderStatus(businessId, orderCode, input) {
        return this.sellerOrderRequest(businessId, '/' + encodeURIComponent(orderCode) + '/status', input);
    }
    async confirmBusinessPickup(businessId, orderCode, code) {
        const baseUrl = this.config.get('CORE_API_URL')?.replace(/\/+$/, '');
        const key = this.config.get('CORE_INTEGRATION_API_KEY');
        if (!baseUrl || !key)
            throw new common_1.ServiceUnavailableException('اتصال امن تحویل حضوری پیکربندی نشده است.');
        let response;
        try {
            response = await fetch(baseUrl + '/integration/business-pickup/' + encodeURIComponent(businessId) + '/' + encodeURIComponent(orderCode) + '/confirm', {
                method: 'POST', headers: { 'content-type': 'application/json', 'x-core-integration-key': key },
                body: JSON.stringify({ code }), signal: AbortSignal.timeout(12000),
            });
        }
        catch {
            throw new common_1.ServiceUnavailableException('ارتباط با تأیید تحویل دهات برقرار نشد.');
        }
        const payload = await response.json().catch(() => ({}));
        if (response.status === 400)
            throw new common_1.BadRequestException(payload?.message ?? 'کد تحویل معتبر نیست.');
        if (response.status === 403)
            throw new common_1.ForbiddenException(payload?.message ?? 'دسترسی تحویل مجاز نیست.');
        if (response.status === 404)
            throw new common_1.NotFoundException(payload?.message ?? 'سفارش پیدا نشد.');
        if (response.status === 409)
            throw new common_1.ConflictException(payload?.message ?? 'تحویل سفارش در این مرحله مجاز نیست.');
        if (!response.ok)
            throw new common_1.ServiceUnavailableException(payload?.message ?? 'ثبت تحویل ناموفق بود.');
        return payload;
    }
    async listPendingBusinessMarketplaceSettlements(businessId) {
        if (!/^[a-f\d]{24}$/i.test(businessId ?? ''))
            throw new common_1.BadRequestException('شناسه کسب‌وکار برای دریافت تسویه‌ها معتبر نیست.');
        const baseUrl = this.config.get('CORE_API_URL')?.replace(/\/+$/, '');
        const serviceToken = this.config.get('CORE_SERVICE_TOKEN');
        if (!baseUrl || !serviceToken)
            throw new common_1.ServiceUnavailableException('اتصال امن به تسویه‌های بازارگاه دهات پیکربندی نشده است.');
        let response;
        try {
            response = await fetch(baseUrl + '/internal/business-orders/' + encodeURIComponent(businessId) + '/settlements/pending?limit=100', {
                headers: { 'x-internal-service-token': serviceToken },
                signal: AbortSignal.timeout(12_000),
            });
        }
        catch {
            throw new common_1.ServiceUnavailableException('دریافت تسویه‌های بازارگاه دهات ناموفق بود.');
        }
        let payload = {};
        try {
            payload = await response.json();
        }
        catch {
            payload = {};
        }
        if (!response.ok)
            throw new common_1.ServiceUnavailableException(typeof payload.message === 'string' ? payload.message : 'دریافت تسویه‌های بازارگاه دهات ناموفق بود.');
        if (!Array.isArray(payload.items))
            throw new common_1.ServiceUnavailableException('ساختار تسویه‌های بازارگاه دهات معتبر نیست.');
        return payload.items;
    }
    async diagnoseBusinessMarketplaceOrder(businessId, orderNumber) {
        if (!/^[a-f\d]{24}$/i.test(businessId ?? '') || !/^[a-zA-Z0-9-]{1,80}$/.test(orderNumber ?? '')) {
            throw new common_1.BadRequestException('شناسه کسب‌وکار یا شماره سفارش برای ردیابی معتبر نیست.');
        }
        try {
            const detail = await this.getCoreSellerOrder(businessId, orderNumber);
            const lines = Array.isArray(detail.items) ? detail.items : [];
            return {
                available: true, found: true,
                orderStatus: String(detail.meta?.orderStatus ?? 'pending_acceptance'),
                paymentStatus: String(detail.meta?.paymentStatus ?? 'unknown'),
                totalLineCount: lines.length,
                sellerLineCount: lines.length,
                businessCandidateLineCount: lines.length,
                mappedItemCount: lines.filter((line) => line.offerId && line.qualityCode).length,
                businessSyncStatus: 'direct_core_order',
                eligibleForCoreSync: true,
                businessAccountingPayloadReady: false,
                coreReasons: [], payloadReasons: [],
            };
        }
        catch (error) {
            if (error instanceof common_1.NotFoundException)
                return { available: true, found: false };
            throw error;
        }
    }
    async reserveBusinessMarketplaceOrder(businessId, orderId) {
        if (!/^[a-f\d]{24}$/i.test(businessId ?? '') || !/^[a-f\d]{64}$/i.test(orderId ?? '')) {
            throw new common_1.BadRequestException('شناسه کسب‌وکار یا سفارش برای رزرو موجودی معتبر نیست.');
        }
        return this.postBusinessOrderAction('/internal/business-orders/' + encodeURIComponent(businessId) + '/' + encodeURIComponent(orderId) + '/reserve', {}, 'رزرو موجودی سفارش در دهات ناموفق بود.');
    }
    async updateBusinessMarketplaceOrderFulfillment(businessId, orderId, status, schedule) {
        if (!/^[a-f\d]{24}$/i.test(businessId ?? '') || !/^[a-f\d]{64}$/i.test(orderId ?? '') ||
            !['accepted', 'preparing', 'ready'].includes(status)) {
            throw new common_1.BadRequestException('شناسه یا مرحله پردازش سفارش بازارگاه معتبر نیست.');
        }
        if (status === 'accepted' && (!schedule ||
            !/^\d{4}-\d{2}-\d{2}$/.test(schedule.loadingDate) ||
            !['morning', 'afternoon', 'evening'].includes(schedule.loadingSlot))) {
            throw new common_1.BadRequestException('زمان بارگیری برای تأیید سفارش الزامی و معتبر است.');
        }
        const baseUrl = this.config.get('CORE_API_URL')?.replace(/\/+$/, '');
        const serviceToken = this.config.get('CORE_SERVICE_TOKEN');
        if (!baseUrl || !serviceToken)
            throw new common_1.ServiceUnavailableException('اتصال امن به پردازش سفارش‌های دهات پیکربندی نشده است.');
        let response;
        try {
            response = await fetch(baseUrl + '/internal/business-orders/' + encodeURIComponent(businessId) + '/' + encodeURIComponent(orderId) + '/fulfillment', {
                method: 'PATCH',
                headers: { 'content-type': 'application/json', 'x-internal-service-token': serviceToken },
                body: JSON.stringify({ status, ...(status === 'accepted' && schedule ? schedule : {}) }),
                signal: AbortSignal.timeout(12_000),
            });
        }
        catch {
            throw new common_1.ServiceUnavailableException('به‌روزرسانی مرحله سفارش در دهات ناموفق بود.');
        }
        let payload = {};
        try {
            payload = await response.json();
        }
        catch {
            payload = {};
        }
        const message = typeof payload.message === 'string' ? payload.message : 'به‌روزرسانی مرحله سفارش در دهات ناموفق بود.';
        if (response.status === 400)
            throw new common_1.BadRequestException(message);
        if (response.status === 401)
            throw new common_1.UnauthorizedException(message);
        if (response.status === 403)
            throw new common_1.ForbiddenException(message);
        if (response.status === 404)
            throw new common_1.NotFoundException(message);
        if (response.status === 409)
            throw new common_1.ConflictException(message);
        if (!response.ok)
            throw new common_1.ServiceUnavailableException(message);
        return payload;
    }
    async acknowledgeBusinessMarketplaceSettlement(businessId, orderId, externalDocumentId, walletTransactionId) {
        if (!/^[a-f\d]{24}$/i.test(businessId ?? '') || !/^[a-f\d]{64}$/i.test(orderId ?? '') ||
            !externalDocumentId?.trim() || externalDocumentId.length > 120 ||
            !walletTransactionId?.trim() || walletTransactionId.length > 180) {
            throw new common_1.BadRequestException('اطلاعات تأیید تسویه کسب‌وکار معتبر نیست.');
        }
        return this.postBusinessOrderAction('/internal/business-orders/' + encodeURIComponent(businessId) + '/' + encodeURIComponent(orderId) + '/settlements/ack', { externalDocumentId, walletTransactionId }, 'تأیید تسویه ریالی کسب‌وکار در دهات ناموفق بود.');
    }
    async acknowledgeBusinessMarketplaceOrder(businessId, orderId, externalDocumentId) {
        if (!/^[a-f\d]{24}$/i.test(businessId ?? '') || !/^[a-f\d]{64}$/i.test(orderId ?? '') ||
            !externalDocumentId?.trim() || externalDocumentId.length > 120) {
            throw new common_1.BadRequestException('اطلاعات تأیید فاکتور سفارش بازارگاه معتبر نیست.');
        }
        return this.postBusinessOrderAction('/internal/business-orders/' + encodeURIComponent(businessId) + '/' + encodeURIComponent(orderId) + '/ack', { externalDocumentId }, 'تأیید ثبت فاکتور کسب‌وکار در دهات ناموفق بود.');
    }
    async postBusinessOrderAction(path, body, fallbackMessage) {
        const baseUrl = this.config.get('CORE_API_URL')?.replace(/\/+$/, '');
        const serviceToken = this.config.get('CORE_SERVICE_TOKEN');
        if (!baseUrl || !serviceToken)
            throw new common_1.ServiceUnavailableException('اتصال امن به سفارش‌های بازارگاه دهات پیکربندی نشده است.');
        let response;
        try {
            response = await fetch(baseUrl + path, {
                method: 'POST',
                headers: { 'content-type': 'application/json', 'x-internal-service-token': serviceToken },
                body: JSON.stringify(body),
                signal: AbortSignal.timeout(12_000),
            });
        }
        catch {
            throw new common_1.ServiceUnavailableException(fallbackMessage);
        }
        let payload = {};
        try {
            payload = await response.json();
        }
        catch {
            payload = {};
        }
        const message = typeof payload.message === 'string' ? payload.message : fallbackMessage;
        if (response.status === 400)
            throw new common_1.BadRequestException(message);
        if (response.status === 401)
            throw new common_1.UnauthorizedException(message);
        if (response.status === 403)
            throw new common_1.ForbiddenException(message);
        if (response.status === 404)
            throw new common_1.NotFoundException(message);
        if (response.status === 409)
            throw new common_1.ConflictException(message);
        if (!response.ok)
            throw new common_1.ServiceUnavailableException(message);
        return payload;
    }
    async requestCatalog(collection, id, query) {
        const baseUrl = this.config.get('CORE_API_URL')?.replace(/\/+$/, '');
        const integrationKey = this.config.get('CORE_INTEGRATION_API_KEY') || this.config.get('CORE_SERVICE_TOKEN');
        if (!baseUrl || !integrationKey)
            throw new common_1.ServiceUnavailableException('اتصال امن به کاتالوگ دهات پیکربندی نشده است.');
        const path = '/internal/business-catalog/' + collection + (id ? '/' + encodeURIComponent(id) : '');
        const url = new URL(baseUrl + path);
        if (query) {
            url.searchParams.set('page', String(query.page));
            url.searchParams.set('limit', String(query.limit));
            if (query.search)
                url.searchParams.set('search', query.search);
        }
        let response;
        try {
            response = await fetch(url, {
                headers: { 'x-core-integration-key': integrationKey },
                signal: AbortSignal.timeout(7000),
                cache: 'no-store',
            });
        }
        catch {
            throw new common_1.ServiceUnavailableException('دریافت کاتالوگ دهات ناموفق بود؛ اتصال CORE_API_URL را بررسی کنید.');
        }
        if (response.status === 401)
            throw new common_1.UnauthorizedException('کلید ارتباط امن Business با هسته معتبر نیست؛ CORE_INTEGRATION_API_KEY دو سامانه را بررسی کنید.');
        if (response.status === 403)
            throw new common_1.ForbiddenException('دسترسی سرویس Business به کاتالوگ مرکزی مجاز نیست.');
        if (response.status === 404) {
            if (id)
                throw new common_1.NotFoundException('رکورد کاتالوگ دهات پیدا نشد یا غیرفعال است.');
            throw new common_1.ServiceUnavailableException('مسیر دریافت کاتالوگ کسب‌وکار در Core پیدا نشد؛ هسته دهات را به آخرین نسخه main بروزرسانی و Restart کنید.');
        }
        if (!response.ok)
            throw new common_1.ServiceUnavailableException('کاتالوگ دهات در دسترس نیست.');
        return response.json();
    }
    async resolveTenantForMember(memberAccessToken, organizationCode) {
        if (!this.isCoreIntegrationEnabled())
            throw new common_1.ServiceUnavailableException('ورود یکپارچه در حالت مستقل Business فعال نیست.');
        const baseUrl = this.config.get('CORE_API_URL')?.replace(/\/+$/, '');
        const integrationKey = this.config.get('CORE_INTEGRATION_API_KEY') || this.config.get('CORE_SERVICE_TOKEN');
        if (!baseUrl || !integrationKey)
            throw new common_1.ServiceUnavailableException('اتصال هویت مرکزی Business پیکربندی نشده است.');
        let response;
        try {
            response = await fetch(baseUrl + '/integration/business-tenants/resolve-for-member', {
                method: 'POST', headers: { 'content-type': 'application/json', 'x-core-integration-key': integrationKey },
                body: JSON.stringify({ token: memberAccessToken, organizationCode: organizationCode.trim().toLowerCase() }),
                signal: AbortSignal.timeout(7000),
            });
        }
        catch {
            throw new common_1.ServiceUnavailableException('تأیید عضویت در هسته دهات ناموفق بود.');
        }
        let payload = {};
        try {
            payload = await response.json();
        }
        catch {
            payload = {};
        }
        if (response.status === 401)
            throw new common_1.UnauthorizedException('نشست مرکزی معتبر نیست یا منقضی شده است.');
        if (response.status === 403)
            throw new common_1.ForbiddenException(typeof payload.message === 'string' ? payload.message : 'عضویت فعال در این کسب‌وکار ندارید.');
        if (response.status === 404) {
            const upstreamMessage = typeof payload.message === 'string' ? payload.message : 'No response message';
            // Core's resolve-for-member controller returns 403 for an unknown/unapproved
            // organization or inactive membership. A 404 therefore means the configured
            // Core URL points to a process/version where this route is absent.
            this.logger.error('Core tenant-resolution endpoint returned 404: url=' +
                baseUrl + '/integration/business-tenants/resolve-for-member; upstreamMessage=' + upstreamMessage);
            throw new common_1.ServiceUnavailableException('مسیر شناسایی فضای کاری در Core پیدا نشد. آدرس CORE_API_URL و نسخه در حال اجرای Core را بررسی و Core را به آخرین نسخه main بروزرسانی و Restart کنید.');
        }
        if (!response.ok)
            throw new common_1.ServiceUnavailableException('دریافت فضای کاری از هسته دهات ناموفق بود.');
        const descriptor = payload;
        if (!/^[a-f\d]{24}$/i.test(descriptor.businessId ?? '') || descriptor.tenantId !== descriptor.businessId ||
            !/^[a-zA-Z0-9_-]{1,63}$/.test(descriptor.databaseName ?? '') || !descriptor.clusterId ||
            !descriptor.member?.id || !descriptor.membership?.businessRole) {
            throw new common_1.ServiceUnavailableException('پاسخ فضای کاری از هسته دهات معتبر نیست.');
        }
        return descriptor;
    }
    async assertCapability(subjectId, organizationId, capability) {
        const baseUrl = this.config.get('CORE_API_URL')?.replace(/\/+$/, '');
        const integrationKey = this.config.get('CORE_INTEGRATION_API_KEY') || this.config.get('CORE_SERVICE_TOKEN');
        if (!baseUrl || !integrationKey)
            throw new common_1.ServiceUnavailableException('اتصال بررسی مجوز مرکزی پیکربندی نشده است.');
        let response;
        try {
            response = await fetch(baseUrl + '/integration/identity/capabilities/check', {
                method: 'POST', headers: { 'content-type': 'application/json', 'x-core-integration-key': integrationKey },
                body: JSON.stringify({ subjectId, organizationId, capability }), signal: AbortSignal.timeout(7000),
            });
        }
        catch {
            throw new common_1.ServiceUnavailableException('بررسی مجوز مرکزی در دسترس نیست.');
        }
        if (!response.ok)
            throw new common_1.ServiceUnavailableException('بررسی مجوز مرکزی ناموفق بود.');
        const result = await response.json();
        if (result.allowed !== true)
            throw new common_1.ForbiddenException('برای این عملیات مجوز پلتفرمی معتبر ندارید.');
    }
    async getProducerAuthorization(subjectId, organizationId) {
        const baseUrl = this.config.get('CORE_API_URL')?.trim().replace(/\/+$/, '');
        const integrationKey = this.config.get('CORE_INTEGRATION_API_KEY') || this.config.get('CORE_SERVICE_TOKEN');
        if (!baseUrl || !integrationKey)
            throw new common_1.ServiceUnavailableException('اتصال مجوز تولیدکننده به هسته مرکزی پیکربندی نشده است.');
        const url = baseUrl + '/integration/account-upgrades/producer-authorization/' +
            encodeURIComponent(organizationId) + '?memberId=' + encodeURIComponent(subjectId);
        let response;
        try {
            response = await fetch(url, {
                headers: { 'x-core-integration-key': integrationKey },
                signal: AbortSignal.timeout(7000),
                cache: 'no-store',
            });
        }
        catch {
            throw new common_1.ServiceUnavailableException('دریافت دسته‌بندی‌های مجاز تولیدکننده از هسته مرکزی ناموفق بود.');
        }
        const payload = await response.json().catch(() => ({}));
        if (response.status === 400)
            throw new common_1.BadRequestException(typeof payload.message === 'string' ? payload.message : 'درخواست بررسی مجوز تولیدکننده معتبر نیست.');
        if (response.status === 401 || response.status === 403)
            throw new common_1.ForbiddenException(typeof payload.message === 'string' ? payload.message : 'دسترسی به اطلاعات مجوز تولیدکننده مجاز نیست.');
        if (!response.ok)
            throw new common_1.ServiceUnavailableException('دریافت مجوز تولیدکننده از هسته مرکزی ناموفق بود.');
        return {
            isProducer: payload.isProducer === true,
            approved: payload.approved === true,
            requestStatus: typeof payload.requestStatus === 'string' ? payload.requestStatus : null,
            productCategoryCodes: Array.isArray(payload.productCategoryCodes)
                ? payload.productCategoryCodes.map((code) => String(code).toUpperCase())
                : [],
            productCategories: Array.isArray(payload.productCategories)
                ? payload.productCategories.map((item) => ({ code: String(item.code ?? ''), name: String(item.name ?? item.code ?? '') }))
                : [],
        };
    }
    async producerProfileRequest(method, organizationId, subjectId, body) {
        const baseUrl = this.config.get('CORE_API_URL')?.replace(/\/+$/, '');
        const integrationKey = this.config.get('CORE_INTEGRATION_API_KEY') || this.config.get('CORE_SERVICE_TOKEN');
        if (!baseUrl || !integrationKey)
            throw new common_1.ServiceUnavailableException('اتصال پروفایل تولیدکننده به هسته مرکزی پیکربندی نشده است.');
        const suffix = method === 'GET' ? '?subjectId=' + encodeURIComponent(subjectId) : method === 'POST' ? '/submit' : '';
        let response;
        try {
            response = await fetch(baseUrl + '/integration/producer-profiles/' + encodeURIComponent(organizationId) + suffix, {
                method, headers: { 'content-type': 'application/json', 'x-core-integration-key': integrationKey },
                ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
                signal: AbortSignal.timeout(7000), cache: 'no-store',
            });
        }
        catch {
            throw new common_1.ServiceUnavailableException('هسته مرکزی برای پروفایل تولیدکننده در دسترس نیست.');
        }
        const payload = await response.json().catch(() => ({}));
        if (response.status === 403)
            throw new common_1.ForbiddenException(typeof payload.message === 'string' ? payload.message : 'عضویت مجاز در سازمان تولیدکننده ندارید.');
        if (response.status === 404)
            return null;
        if (!response.ok)
            throw new common_1.ServiceUnavailableException('عملیات پروفایل تولیدکننده ناموفق بود.');
        return payload;
    }
    getProducerProfile(subjectId, organizationId) {
        return this.producerProfileRequest('GET', organizationId, subjectId);
    }
    saveProducerProfile(subjectId, organizationId, input) {
        return this.producerProfileRequest('PUT', organizationId, subjectId, { ...input, subjectId });
    }
    submitProducerProfile(subjectId, organizationId) {
        return this.producerProfileRequest('POST', organizationId, subjectId, { subjectId });
    }
    /** The caller provides only identities derived from TenantAccessGuard. */
    async businessNotificationRequest(businessId, readerId, suffix, method, body) {
        if (!/^[a-f0-9]{24}$/i.test(businessId) || !/^[a-f0-9]{24}$/i.test(readerId)) {
            throw new common_1.BadRequestException('شناسه کسب‌وکار یا کاربر معتبر نیست.');
        }
        const base = this.config.get('CORE_API_URL')?.replace(/\/+$/, '');
        const credential = this.config.get('CORE_INTEGRATION_API_KEY') || this.config.get('CORE_SERVICE_TOKEN');
        if (!base || !credential)
            throw new common_1.ServiceUnavailableException('اتصال امن اعلان‌ها به هسته مرکزی پیکربندی نشده است.');
        let response;
        try {
            response = await fetch(base + '/integration/notifications/' + businessId + '/' + readerId + suffix, {
                method, headers: { 'x-core-integration-key': credential, 'Content-Type': 'application/json' },
                ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
                signal: AbortSignal.timeout(7000), cache: 'no-store',
            });
        }
        catch {
            throw new common_1.ServiceUnavailableException('مرکز اعلان‌ها در دسترس نیست.');
        }
        if (response.status === 404)
            throw new common_1.NotFoundException('اعلان پیدا نشد.');
        if (response.status === 400)
            throw new common_1.BadRequestException('درخواست اعلان معتبر نیست.');
        if (!response.ok)
            throw new common_1.ServiceUnavailableException('ارتباط با مرکز اعلان‌ها ناموفق بود.');
        return response.json();
    }
};
exports.CoreIntegrationService = CoreIntegrationService;
exports.CoreIntegrationService = CoreIntegrationService = CoreIntegrationService_1 = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [config_1.ConfigService])
], CoreIntegrationService);
//# sourceMappingURL=core-integration.service.js.map