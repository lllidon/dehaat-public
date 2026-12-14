import { validateEnvironment } from './environment.validation';

describe('validateEnvironment', () => {
  const validEnvironment = {
    JWT_SECRET: 'a-secure-test-secret-with-more-than-32-bytes',
    MEMBER_ACCESS_TOKEN_SECRET: 'a-different-member-session-secret-with-over-32-bytes',
    MONGODB_URI: 'mongodb://127.0.0.1:27017',
    MONGODB_DATABASE: 'dehaat_core_test',
    PORT: '124',
  };

  it('accepts a valid clean database configuration', () => {
    expect(validateEnvironment(validEnvironment)).toMatchObject({
      MONGODB_DATABASE: 'dehaat_core_test',
      PORT: 124,
    });
  });

  it('rejects a weak JWT secret', () => {
    expect(() =>
      validateEnvironment({ ...validEnvironment, JWT_SECRET: 'short' }),
    ).toThrow('JWT_SECRET');
  });

  it('accepts an optional strong integration key and rejects a weak one', () => {
    expect(validateEnvironment({ ...validEnvironment, CORE_INTEGRATION_API_KEY: 'a-secure-integration-key-with-at-least-32-bytes' })).toMatchObject({ CORE_INTEGRATION_API_KEY: 'a-secure-integration-key-with-at-least-32-bytes' });
    expect(() => validateEnvironment({ ...validEnvironment, CORE_INTEGRATION_API_KEY: 'short' })).toThrow('CORE_INTEGRATION_API_KEY');
  });

  it('requires both bootstrap administrator settings together', () => {
    expect(() =>
      validateEnvironment({
        ...validEnvironment,
        BOOTSTRAP_ADMIN_EMAIL: 'admin@example.com',
      }),
    ).toThrow('must be configured together');
  });
});
