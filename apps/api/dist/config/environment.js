"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateEnvironment = validateEnvironment;
function validateEnvironment(env) {
    const nodeEnv = String(env.NODE_ENV ?? 'development');
    if (!['development', 'test', 'production'].includes(nodeEnv))
        throw new Error('NODE_ENV must be development, test or production.');
    const testKeyBase = ['a5aec66ec134b9d0537b454a34321531', 'b554442f37d45d8bc198f2ddb318'].join('');
    const testKeys = { core: testKeyBase + '6030', business: testKeyBase + '4030', service: testKeyBase + '5030' };
    const testJwtSecret = 'DEHAAT_LOCAL_ONLY_BUSINESS_JWT_SECRET_4030_CHANGE_BEFORE_PRODUCTION';
    const port = Number(env.PORT ?? 4030);
    if (!Number.isInteger(port) || port < 1 || port > 65_535)
        throw new Error('PORT must be an integer between 1 and 65535.');
    // Environment variables arrive as strings. Normalize TTLs to numbers here:
    // jsonwebtoken treats numeric strings (e.g. "900") as duration strings in ms,
    // while numeric 900 means 900 seconds.
    const businessAccessTokenTtl = Number(env.BUSINESS_ACCESS_TOKEN_TTL ?? 604800);
    if (!Number.isSafeInteger(businessAccessTokenTtl) || businessAccessTokenTtl <= 0) {
        throw new Error('BUSINESS_ACCESS_TOKEN_TTL must be a positive integer number of seconds.');
    }
    const businessRefreshTokenTtlDays = Number(env.BUSINESS_REFRESH_TOKEN_TTL_DAYS ?? 7);
    if (!Number.isSafeInteger(businessRefreshTokenTtlDays) || businessRefreshTokenTtlDays <= 0) {
        throw new Error('BUSINESS_REFRESH_TOKEN_TTL_DAYS must be a positive integer number of days.');
    }
    const mongoUri = env.TENANT_MONGODB_URI;
    if (mongoUri !== undefined && (typeof mongoUri !== 'string' || !/^mongodb(?:\+srv)?:\/\//.test(mongoUri))) {
        throw new Error('TENANT_MONGODB_URI must use the mongodb:// or mongodb+srv:// scheme.');
    }
    // CORE_API_URL is accepted as either an origin (http://127.0.0.1:6030)
    // or an API base URL (http://127.0.0.1:6030/api). All Core routes in
    // this application are built relative to /api, so normalize it once here.
    let coreApiUrl = '';
    if (env.CORE_API_URL !== undefined && String(env.CORE_API_URL).trim()) {
        try {
            const parsedCoreUrl = new URL(String(env.CORE_API_URL).trim());
            if (!['http:', 'https:'].includes(parsedCoreUrl.protocol) || parsedCoreUrl.search || parsedCoreUrl.hash) {
                throw new Error();
            }
            const pathWithoutTrailingSlash = parsedCoreUrl.pathname.replace(/\/+$/, '');
            if (!/(^|\/)api$/i.test(pathWithoutTrailingSlash)) {
                parsedCoreUrl.pathname = (pathWithoutTrailingSlash + '/api').replace(/^\/\//, '/');
            }
            else {
                parsedCoreUrl.pathname = pathWithoutTrailingSlash;
            }
            coreApiUrl = parsedCoreUrl.toString().replace(/\/+$/, '');
        }
        catch {
            throw new Error('CORE_API_URL must be a valid HTTP(S) origin or API base URL without query/hash.');
        }
    }
    const configuredJwtSecret = typeof env.BUSINESS_JWT_SECRET === 'string' ? env.BUSINESS_JWT_SECRET.trim() : '';
    const jwtSecret = configuredJwtSecret || (nodeEnv !== 'production' ? testJwtSecret : '');
    if (jwtSecret && Buffer.byteLength(jwtSecret) < 32)
        throw new Error('BUSINESS_JWT_SECRET must contain at least 32 bytes.');
    if (nodeEnv === 'production' && (!jwtSecret || Buffer.byteLength(jwtSecret) < 32 || jwtSecret === testJwtSecret)) {
        throw new Error('BUSINESS_JWT_SECRET must be a unique production secret of at least 32 bytes.');
    }
    const swaggerEnabled = String(env.SWAGGER_ENABLED ?? (nodeEnv === 'development' ? 'true' : 'false')).toLowerCase();
    if (!['true', 'false'].includes(swaggerEnabled)) {
        throw new Error('SWAGGER_ENABLED must be true or false.');
    }
    const coreServiceToken = String(env.CORE_SERVICE_TOKEN ?? '') || (nodeEnv !== 'production' ? testKeys.core : '');
    const integrationKey = String(env.CORE_INTEGRATION_API_KEY ?? '') || (nodeEnv !== 'production' ? testKeys.core : '');
    const coreIntegrationEnabled = String(env.CORE_INTEGRATION_ENABLED ?? (env.CORE_API_URL && (coreServiceToken || integrationKey) ? 'true' : 'false')).toLowerCase();
    if (!['true', 'false'].includes(coreIntegrationEnabled))
        throw new Error('CORE_INTEGRATION_ENABLED must be true or false.');
    const configuredCoreMediaBaseUrl = typeof env.CORE_MEDIA_BASE_URL === 'string'
        ? env.CORE_MEDIA_BASE_URL.trim()
        : '';
    let coreMediaBaseUrl = '';
    if (configuredCoreMediaBaseUrl) {
        let parsedCoreMediaBaseUrl;
        try {
            parsedCoreMediaBaseUrl = new URL(configuredCoreMediaBaseUrl);
        }
        catch {
            throw new Error('CORE_MEDIA_BASE_URL must be a valid HTTP(S) origin without a path, query, or hash.');
        }
        if (!['http:', 'https:'].includes(parsedCoreMediaBaseUrl.protocol) ||
            parsedCoreMediaBaseUrl.username ||
            parsedCoreMediaBaseUrl.password ||
            parsedCoreMediaBaseUrl.pathname !== '/' ||
            parsedCoreMediaBaseUrl.search ||
            parsedCoreMediaBaseUrl.hash) {
            throw new Error('CORE_MEDIA_BASE_URL must be a valid HTTP(S) origin without a path, query, or hash.');
        }
        coreMediaBaseUrl = parsedCoreMediaBaseUrl.origin;
    }
    else if (coreApiUrl) {
        coreMediaBaseUrl = new URL(coreApiUrl).origin;
    }
    const coreMediaHost = coreMediaBaseUrl ? new URL(coreMediaBaseUrl).hostname.toLowerCase().replace(/^\[|\]$/g, '') : '';
    if (nodeEnv === 'production' && ['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(coreMediaHost)) {
        throw new Error('CORE_MEDIA_BASE_URL must use an externally reachable Core host in production.');
    }
    if (Buffer.byteLength(integrationKey) < 32 && coreIntegrationEnabled === 'true')
        throw new Error('CORE_INTEGRATION_API_KEY must contain at least 32 bytes.');
    const standaloneId = String(env.BUSINESS_STANDALONE_ID ?? '000000000000000000000001');
    if (!/^[a-f\d]{24}$/i.test(standaloneId))
        throw new Error('BUSINESS_STANDALONE_ID must be a 24-character ObjectId.');
    const standaloneDatabase = String(env.BUSINESS_STANDALONE_DATABASE ?? 'dehaat_business_standalone');
    if (!/^[a-zA-Z0-9_-]{1,63}$/.test(standaloneDatabase))
        throw new Error('BUSINESS_STANDALONE_DATABASE is invalid.');
    const syncEnabled = String(env.MARKETPLACE_SYNC_ENABLED ?? 'false').toLowerCase();
    if (!['true', 'false'].includes(syncEnabled)) {
        throw new Error('MARKETPLACE_SYNC_ENABLED must be true or false.');
    }
    if (coreIntegrationEnabled === 'true' && (!coreApiUrl || (!(typeof env.CORE_SERVICE_TOKEN === 'string' && env.CORE_SERVICE_TOKEN.length >= 32) && !(typeof integrationKey === 'string' && integrationKey.length >= 32)))) {
        throw new Error('CORE_API_URL and a valid CORE_SERVICE_TOKEN or CORE_INTEGRATION_API_KEY are required when Core integration is enabled.');
    }
    const serviceApiUrl = env.SERVICE_API_URL ? String(env.SERVICE_API_URL).replace(/\/+$/, '') : '';
    const serviceIntegrationKey = String(env.SERVICE_INTEGRATION_API_KEY ?? '') || (nodeEnv !== 'production' && serviceApiUrl ? testKeys.service : '');
    if (serviceApiUrl && (!/^https?:\/\//.test(serviceApiUrl) || Buffer.byteLength(serviceIntegrationKey) < 32))
        throw new Error('SERVICE_API_URL requires a valid URL and SERVICE_INTEGRATION_API_KEY with at least 32 bytes.');
    if (!serviceApiUrl && serviceIntegrationKey)
        throw new Error('SERVICE_API_URL is required when SERVICE_INTEGRATION_API_KEY is configured.');
    const provisioningToken = String(env.CORE_PROVISIONING_TOKEN ?? '') || (nodeEnv !== 'production' ? testKeys.business : '');
    if (provisioningToken && Buffer.byteLength(provisioningToken) < 32)
        throw new Error('CORE_PROVISIONING_TOKEN must contain at least 32 bytes.');
    if (nodeEnv === 'production' && (coreServiceToken === testKeys.core || integrationKey === testKeys.core ||
        provisioningToken === testKeys.business || serviceIntegrationKey === testKeys.service))
        throw new Error('Local test integration keys must never be used in production.');
    return {
        ...env,
        NODE_ENV: nodeEnv,
        PORT: port,
        BUSINESS_ACCESS_TOKEN_TTL: businessAccessTokenTtl,
        BUSINESS_REFRESH_TOKEN_TTL_DAYS: businessRefreshTokenTtlDays,
        HOST: String(env.HOST ?? '0.0.0.0'),
        SWAGGER_ENABLED: swaggerEnabled,
        TENANT_DEFAULT_CLUSTER_ID: String(env.TENANT_DEFAULT_CLUSTER_ID ?? 'default'),
        CORE_INTEGRATION_ENABLED: coreIntegrationEnabled,
        CORE_API_URL: coreApiUrl,
        CORE_MEDIA_BASE_URL: coreMediaBaseUrl,
        CORE_SERVICE_TOKEN: coreServiceToken,
        CORE_INTEGRATION_API_KEY: integrationKey,
        BUSINESS_JWT_SECRET: jwtSecret,
        CORE_PROVISIONING_TOKEN: provisioningToken,
        BUSINESS_STANDALONE_ID: standaloneId,
        BUSINESS_STANDALONE_DATABASE: standaloneDatabase,
        BUSINESS_STANDALONE_NAME: String(env.BUSINESS_STANDALONE_NAME ?? 'کسب‌وکار مستقل'),
        SERVICE_API_URL: serviceApiUrl,
        SERVICE_INTEGRATION_API_KEY: serviceIntegrationKey,
        MARKETPLACE_SYNC_ENABLED: syncEnabled,
    };
}
//# sourceMappingURL=environment.js.map