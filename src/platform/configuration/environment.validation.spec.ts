import { validateEnvironment } from './environment.validation';

describe('validateEnvironment', () => {
  const validEnvironment = {
    JWT_SECRET: 'a-secure-test-secret-with-more-than-32-bytes',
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

  it('requires both bootstrap administrator settings together', () => {
    expect(() =>
      validateEnvironment({
        ...validEnvironment,
        BOOTSTRAP_ADMIN_EMAIL: 'admin@example.com',
      }),
    ).toThrow('must be configured together');
  });
});
