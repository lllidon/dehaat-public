"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateEnvironment = validateEnvironment;
function validateEnvironment(env) {
    const nodeEnv = String(env.NODE_ENV ?? 'development');
    if (!['development', 'test', 'production'].includes(nodeEnv))
        throw new Error('NODE_ENV must be development, test or production.');
    const port = Number(env.PORT ?? 3101);
    if (!Number.isInteger(port) || port < 1 || port > 65_535)
        throw new Error('PORT must be an integer between 1 and 65535.');
    const mongoUri = env.TENANT_MONGODB_URI;
    if (mongoUri !== undefined && (typeof mongoUri !== 'string' || !/^mongodb(?:\+srv)?:\/\//.test(mongoUri))) {
        throw new Error('TENANT_MONGODB_URI must use the mongodb:// or mongodb+srv:// scheme.');
    }
    const coreApiUrl = env.CORE_API_URL;
    if (coreApiUrl !== undefined) {
        try {
            new URL(String(coreApiUrl));
        }
        catch {
            throw new Error('CORE_API_URL must be a valid absolute URL.');
        }
    }
    const jwtSecret = env.BUSINESS_JWT_SECRET;
    if (jwtSecret !== undefined && jwtSecret !== '' &&
        (typeof jwtSecret !== 'string' || Buffer.byteLength(jwtSecret) < 32)) {
        throw new Error('BUSINESS_JWT_SECRET must contain at least 32 bytes when configured.');
    }
    if (nodeEnv === 'production' && (typeof jwtSecret !== 'string' || Buffer.byteLength(jwtSecret) < 32)) {
        throw new Error('BUSINESS_JWT_SECRET is required in production and must contain at least 32 bytes.');
    }
    const swaggerEnabled = String(env.SWAGGER_ENABLED ?? (nodeEnv === 'development' ? 'true' : 'false')).toLowerCase();
    if (!['true', 'false'].includes(swaggerEnabled)) {
        throw new Error('SWAGGER_ENABLED must be true or false.');
    }
    const coreIntegrationEnabled = String(env.CORE_INTEGRATION_ENABLED ?? (env.CORE_API_URL && (env.CORE_SERVICE_TOKEN || env.CORE_INTEGRATION_API_KEY) ? 'true' : 'false')).toLowerCase();
    if (!['true', 'false'].includes(coreIntegrationEnabled))
        throw new Error('CORE_INTEGRATION_ENABLED must be true or false.');
    const integrationKey = env.CORE_INTEGRATION_API_KEY;
    if (integrationKey !== undefined && integrationKey !== '' && (typeof integrationKey !== 'string' || Buffer.byteLength(integrationKey) < 32))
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
    const serviceIntegrationKey = String(env.SERVICE_INTEGRATION_API_KEY ?? '');
    if (serviceApiUrl && (!/^https?:\/\//.test(serviceApiUrl) || Buffer.byteLength(serviceIntegrationKey) < 32))
        throw new Error('SERVICE_API_URL requires a valid URL and SERVICE_INTEGRATION_API_KEY with at least 32 bytes.');
    if (!serviceApiUrl && serviceIntegrationKey)
        throw new Error('SERVICE_API_URL is required when SERVICE_INTEGRATION_API_KEY is configured.');
    const provisioningToken = env.CORE_PROVISIONING_TOKEN;
    if (provisioningToken !== undefined && provisioningToken !== '' &&
        (typeof provisioningToken !== 'string' || Buffer.byteLength(provisioningToken) < 32)) {
        throw new Error('CORE_PROVISIONING_TOKEN must contain at least 32 bytes.');
    }
    return {
        ...env,
        NODE_ENV: nodeEnv,
        PORT: port,
        HOST: String(env.HOST ?? '0.0.0.0'),
        SWAGGER_ENABLED: swaggerEnabled,
        TENANT_DEFAULT_CLUSTER_ID: String(env.TENANT_DEFAULT_CLUSTER_ID ?? 'default'),
        CORE_INTEGRATION_ENABLED: coreIntegrationEnabled,
        CORE_INTEGRATION_API_KEY: integrationKey ?? '',
        BUSINESS_STANDALONE_ID: standaloneId,
        BUSINESS_STANDALONE_DATABASE: standaloneDatabase,
        BUSINESS_STANDALONE_NAME: String(env.BUSINESS_STANDALONE_NAME ?? 'کسب‌وکار مستقل'),
        SERVICE_API_URL: serviceApiUrl,
        SERVICE_INTEGRATION_API_KEY: serviceIntegrationKey,
        MARKETPLACE_SYNC_ENABLED: syncEnabled,
    };
}
//# sourceMappingURL=environment.js.map