export function validateEnvironment(
  environment: Record<string, unknown>,
): Record<string, unknown> {
  const jwtSecret =
    typeof environment.JWT_SECRET === 'string' ? environment.JWT_SECRET.trim() : '';

  if (Buffer.byteLength(jwtSecret, 'utf8') < 32) {
    throw new Error('JWT_SECRET must contain at least 32 bytes.');
  }

  const mongoUri =
    typeof environment.MONGODB_URI === 'string'
      ? environment.MONGODB_URI.trim()
      : 'mongodb://127.0.0.1:27017';

  if (!/^mongodb(?:\+srv)?:\/\//.test(mongoUri)) {
    throw new Error('MONGODB_URI must use mongodb:// or mongodb+srv://.');
  }

  const databaseName =
    typeof environment.MONGODB_DATABASE === 'string'
      ? environment.MONGODB_DATABASE.trim()
      : 'dehaat_core';

  if (!/^[a-zA-Z0-9_-]{1,63}$/.test(databaseName)) {
    throw new Error('MONGODB_DATABASE is not a valid database name.');
  }

  const port = Number(environment.PORT ?? 3124);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('PORT must be an integer between 1 and 65535.');
  }

  const adminEmail =
    typeof environment.BOOTSTRAP_ADMIN_EMAIL === 'string'
      ? environment.BOOTSTRAP_ADMIN_EMAIL.trim().toLowerCase()
      : '';
  const adminPassword =
    typeof environment.BOOTSTRAP_ADMIN_PASSWORD === 'string'
      ? environment.BOOTSTRAP_ADMIN_PASSWORD
      : '';

  if (Boolean(adminEmail) !== Boolean(adminPassword)) {
    throw new Error(
      'BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD must be configured together.',
    );
  }

  const localBootstrap = environment.NODE_ENV !== 'production' && environment.ALLOW_INSECURE_LOCAL_BOOTSTRAP === 'true';
  if (adminPassword && (adminPassword.length < (localBootstrap ? 6 : 12) || adminPassword.length > 128)) {
    throw new Error('BOOTSTRAP_ADMIN_PASSWORD must contain 12 to 128 characters.');
  }

  const integrationKey = typeof environment.CORE_INTEGRATION_API_KEY === 'string' ? environment.CORE_INTEGRATION_API_KEY.trim() : '';
  if (integrationKey && Buffer.byteLength(integrationKey, 'utf8') < 32) throw new Error('CORE_INTEGRATION_API_KEY must contain at least 32 bytes when configured.');

  return {
    ...environment,
    NODE_ENV: environment.NODE_ENV ?? 'development',
    JWT_SECRET: jwtSecret,
    MONGODB_URI: mongoUri,
    MONGODB_DATABASE: databaseName,
    PORT: port,
    CORE_INTEGRATION_API_KEY: integrationKey,
    BOOTSTRAP_ADMIN_EMAIL: adminEmail,
    BOOTSTRAP_ADMIN_PASSWORD: adminPassword,
  };
}
