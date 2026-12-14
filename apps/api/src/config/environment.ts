export function validateEnvironment(env: Record<string, unknown>) {
  const nodeEnv = String(env.NODE_ENV ?? 'development');
  if (!['development', 'test', 'production'].includes(nodeEnv)) throw new Error('NODE_ENV must be development, test or production.');
  const testKeyBase = ['a5aec66ec134b9d0537b454a34321531', 'b554442f37d45d8bc198f2ddb318'].join('');
  const testCoreKey = testKeyBase + '6030';
  const testServiceKey = testKeyBase + '5030';

  const port = Number(env.PORT ?? 5030);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be between 1 and 65535.');

  const mongoUri = String(env.SERVICE_MONGODB_URI ?? '');
  if (!/^mongodb(?:\+srv)?:\/\//.test(mongoUri)) throw new Error('SERVICE_MONGODB_URI must use mongodb:// or mongodb+srv://.');

  const integrationKey = String(env.CORE_INTEGRATION_API_KEY ?? '') || (nodeEnv !== 'production' ? testCoreKey : '');
  if (Buffer.byteLength(integrationKey) < 32) throw new Error('CORE_INTEGRATION_API_KEY must contain at least 32 bytes.');
  if (nodeEnv === 'production' && integrationKey === testCoreKey) throw new Error('The local test CORE_INTEGRATION_API_KEY must never be used in production.');

  let coreApiUrl: string;
  try { coreApiUrl = new URL(String(env.CORE_API_URL ?? '')).toString().replace(/\/$/, ''); }
  catch { throw new Error('CORE_API_URL must be an absolute URL including the /api prefix.'); }

  const serviceKey = String(env.SERVICE_INTEGRATION_API_KEY ?? '') || (nodeEnv !== 'production' ? testServiceKey : '');
  if (serviceKey && Buffer.byteLength(serviceKey) < 32) throw new Error('SERVICE_INTEGRATION_API_KEY must contain at least 32 bytes.');
  if (nodeEnv === 'production' && serviceKey === testServiceKey) throw new Error('The local test SERVICE_INTEGRATION_API_KEY must never be used in production.');

  const swaggerEnabled = String(env.SWAGGER_ENABLED ?? (nodeEnv === 'development' ? 'true' : 'false')).toLowerCase();
  if (!['true', 'false'].includes(swaggerEnabled)) throw new Error('SWAGGER_ENABLED must be true or false.');

  return {
    ...env,
    NODE_ENV: nodeEnv,
    PORT: port,
    HOST: String(env.HOST ?? '0.0.0.0'),
    SERVICE_MONGODB_URI: mongoUri,
    SERVICE_MONGODB_DATABASE: String(env.SERVICE_MONGODB_DATABASE ?? 'dehaat_service'),
    CORE_API_URL: coreApiUrl,
    CORE_INTEGRATION_API_KEY: integrationKey,
    SERVICE_INTEGRATION_API_KEY: serviceKey,
    CORS_ORIGINS: String(env.CORS_ORIGINS ?? ''),
    SWAGGER_ENABLED: swaggerEnabled === 'true',
  };
}
