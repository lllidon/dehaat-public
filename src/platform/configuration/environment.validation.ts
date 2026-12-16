export function validateEnvironment(environment: Record<string, unknown>): Record<string, unknown> {
  const nodeEnv = String(environment.NODE_ENV ?? 'development');
  const testKeys = {
    core: 'a5aec66ec134b9d0537b454a34321531b554442f37d45d8bc198f2ddb3186030',
    business: 'a5aec66ec134b9d0537b454a34321531b554442f37d45d8bc198f2ddb3184030',
    service: 'a5aec66ec134b9d0537b454a34321531b554442f37d45d8bc198f2ddb3185030',
  };
  const testJwtSecret = 'DEHAAT_LOCAL_ONLY_CORE_PANEL_JWT_SECRET_6030_CHANGE_BEFORE_PRODUCTION';
  const testMemberSecret = 'DEHAAT_LOCAL_ONLY_MEMBER_ACCESS_TOKEN_SECRET_6030_CHANGE_BEFORE_PRODUCTION';
  const configuredJwtSecret = typeof environment.JWT_SECRET === 'string' ? environment.JWT_SECRET.trim() : '';
  const jwtSecret = configuredJwtSecret || (nodeEnv !== 'production' ? testJwtSecret : '');
  if (Buffer.byteLength(jwtSecret, 'utf8') < 32) throw new Error('JWT_SECRET must contain at least 32 bytes.');
  if (nodeEnv === 'production' && jwtSecret === testJwtSecret) throw new Error('The local test JWT_SECRET must never be used in production.');

  const mongoUri = typeof environment.MONGODB_URI === 'string' ? environment.MONGODB_URI.trim() : 'mongodb://127.0.0.1:27017';
  if (!/^mongodb(?:\+srv)?:\/\//.test(mongoUri)) throw new Error('MONGODB_URI must use mongodb:// or mongodb+srv://.');

  const databaseName = typeof environment.MONGODB_DATABASE === 'string' ? environment.MONGODB_DATABASE.trim() : 'dehaat_core';
  if (!/^[a-zA-Z0-9_-]{1,63}$/.test(databaseName)) throw new Error('MONGODB_DATABASE is not a valid database name.');

  const port = Number(environment.PORT ?? 6030);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be an integer between 1 and 65535.');

  const configuredPublicMediaBaseUrl = typeof environment.PUBLIC_MEDIA_BASE_URL === 'string'
    ? environment.PUBLIC_MEDIA_BASE_URL.trim()
    : '';
  const publicMediaBaseUrl = configuredPublicMediaBaseUrl || (nodeEnv !== 'production' ? 'http://localhost:' + port : '');
  if (!publicMediaBaseUrl) throw new Error('PUBLIC_MEDIA_BASE_URL is required in production.');
  let parsedPublicMediaBaseUrl: URL;
  try {
    parsedPublicMediaBaseUrl = new URL(publicMediaBaseUrl);
  } catch {
    throw new Error('PUBLIC_MEDIA_BASE_URL must be a valid HTTP(S) origin without a path, query, or hash.');
  }
  if (
    (parsedPublicMediaBaseUrl.protocol !== 'http:' && parsedPublicMediaBaseUrl.protocol !== 'https:') ||
    parsedPublicMediaBaseUrl.username ||
    parsedPublicMediaBaseUrl.password ||
    parsedPublicMediaBaseUrl.pathname !== '/' ||
    parsedPublicMediaBaseUrl.search ||
    parsedPublicMediaBaseUrl.hash
  ) {
    throw new Error('PUBLIC_MEDIA_BASE_URL must be a valid HTTP(S) origin without a path, query, or hash.');
  }
  const publicMediaHost = parsedPublicMediaBaseUrl.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (nodeEnv === 'production' && ['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(publicMediaHost)) {
    throw new Error('PUBLIC_MEDIA_BASE_URL must use an externally reachable host in production.');
  }
  const normalizedPublicMediaBaseUrl = parsedPublicMediaBaseUrl.origin;

  const adminEmail = typeof environment.BOOTSTRAP_ADMIN_EMAIL === 'string' ? environment.BOOTSTRAP_ADMIN_EMAIL.trim().toLowerCase() : '';
  const adminPassword = typeof environment.BOOTSTRAP_ADMIN_PASSWORD === 'string' ? environment.BOOTSTRAP_ADMIN_PASSWORD : '';
  if (Boolean(adminEmail) !== Boolean(adminPassword)) throw new Error('BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD must be configured together.');
  const localBootstrap = environment.NODE_ENV !== 'production' && environment.ALLOW_INSECURE_LOCAL_BOOTSTRAP === 'true';
  if (adminPassword && (adminPassword.length < (localBootstrap ? 6 : 12) || adminPassword.length > 128)) throw new Error('BOOTSTRAP_ADMIN_PASSWORD must contain 12 to 128 characters.');

  const configuredIntegrationKey = typeof environment.CORE_INTEGRATION_API_KEY === 'string' ? environment.CORE_INTEGRATION_API_KEY.trim() : '';
  const integrationKey = configuredIntegrationKey || (nodeEnv !== 'production' ? testKeys.core : '');
  if (integrationKey && Buffer.byteLength(integrationKey, 'utf8') < 32) throw new Error('CORE_INTEGRATION_API_KEY must contain at least 32 bytes when configured.');

  const serviceApiUrl = typeof environment.SERVICE_API_URL === 'string' ? environment.SERVICE_API_URL.trim().replace(/\/+$/, '') : '';
  const configuredServiceIntegrationKey = typeof environment.SERVICE_INTEGRATION_API_KEY === 'string' ? environment.SERVICE_INTEGRATION_API_KEY.trim() : '';
  const serviceIntegrationKey = configuredServiceIntegrationKey || (nodeEnv !== 'production' && serviceApiUrl ? testKeys.service : '');
  if (Boolean(serviceApiUrl) !== Boolean(serviceIntegrationKey)) throw new Error('SERVICE_API_URL and SERVICE_INTEGRATION_API_KEY must be configured together.');
  if (serviceApiUrl && (!/^https?:\/\//.test(serviceApiUrl) || Buffer.byteLength(serviceIntegrationKey, 'utf8') < 32)) throw new Error('SERVICE_API_URL must be valid and SERVICE_INTEGRATION_API_KEY must contain at least 32 bytes.');

  const businessApiInternalUrl = typeof environment.BUSINESS_API_INTERNAL_URL === 'string' ? environment.BUSINESS_API_INTERNAL_URL.trim() : '';
  const configuredCoreProvisioningToken = typeof environment.CORE_PROVISIONING_TOKEN === 'string' ? environment.CORE_PROVISIONING_TOKEN.trim() : '';
  const coreProvisioningToken = configuredCoreProvisioningToken || (nodeEnv !== 'production' && businessApiInternalUrl ? testKeys.business : '');
  if (Boolean(businessApiInternalUrl) !== Boolean(coreProvisioningToken)) {
    throw new Error('BUSINESS_API_INTERNAL_URL and CORE_PROVISIONING_TOKEN must be configured together.');
  }
  if (businessApiInternalUrl && ((!businessApiInternalUrl.startsWith('http://') && !businessApiInternalUrl.startsWith('https://')) || Buffer.byteLength(coreProvisioningToken, 'utf8') < 32)) {
    throw new Error('BUSINESS_API_INTERNAL_URL must be a valid HTTP(S) URL and CORE_PROVISIONING_TOKEN must contain at least 32 bytes.');
  }

  const configuredMemberSecret = typeof environment.MEMBER_ACCESS_TOKEN_SECRET === 'string' ? environment.MEMBER_ACCESS_TOKEN_SECRET.trim() : '';
  const memberSecret = configuredMemberSecret || (nodeEnv !== 'production' ? testMemberSecret : '');
  if (Buffer.byteLength(memberSecret, 'utf8') < 32) throw new Error('MEMBER_ACCESS_TOKEN_SECRET must contain at least 32 bytes.');
  if (nodeEnv === 'production' && memberSecret === testMemberSecret) throw new Error('The local test MEMBER_ACCESS_TOKEN_SECRET must never be used in production.');

  if (nodeEnv === 'production' && (
    integrationKey === testKeys.core ||
    serviceIntegrationKey === testKeys.service ||
    coreProvisioningToken === testKeys.business
  )) throw new Error('Local test integration keys must never be used in production.');
  let oidcClients = environment.CORE_OIDC_CLIENTS ?? '[]';
  if (typeof oidcClients !== 'string') throw new Error('CORE_OIDC_CLIENTS must be a JSON string.');
  try {
    const clients = JSON.parse(oidcClients);
    if (!Array.isArray(clients)) throw new Error();
    for (const client of clients) {
      if (!client.clientId || !/^dehaat-(business|service)-api$/.test(client.audience) || !Array.isArray(client.redirectUris) || !Array.isArray(client.scopes)) throw new Error();
    }
  } catch { throw new Error('CORE_OIDC_CLIENTS must be a valid JSON array of client registrations.'); }
  if (environment.NODE_ENV === 'production' && oidcClients !== '[]' && memberSecret.length < 32) {
    throw new Error('MEMBER_ACCESS_TOKEN_SECRET is required when CORE_OIDC_CLIENTS is configured.');
  }

  return { ...environment, NODE_ENV: nodeEnv, JWT_SECRET: jwtSecret, MONGODB_URI: mongoUri,
    MONGODB_DATABASE: databaseName, PORT: port, PUBLIC_MEDIA_BASE_URL: normalizedPublicMediaBaseUrl, CORE_INTEGRATION_API_KEY: integrationKey,
    MEMBER_ACCESS_TOKEN_SECRET: memberSecret, CORE_OIDC_CLIENTS: oidcClients,
    CORE_TENANT_CLUSTER_ID: String(environment.CORE_TENANT_CLUSTER_ID ?? 'default'),
    BUSINESS_API_INTERNAL_URL: businessApiInternalUrl, CORE_PROVISIONING_TOKEN: coreProvisioningToken,
    SERVICE_API_URL: serviceApiUrl, SERVICE_INTEGRATION_API_KEY: serviceIntegrationKey,
    BOOTSTRAP_ADMIN_EMAIL: adminEmail, BOOTSTRAP_ADMIN_PASSWORD: adminPassword };
}
