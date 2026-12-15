import { loadEnv } from '../../src/config/env';

describe('env config', () => {
  it('loads valid environment variables with defaults', () => {
    const config = loadEnv({
      MONGODB_URI: 'mongodb://localhost:27017/loglens_test',
      JWT_SECRET: 'super-secret',
    });

    expect(config).toEqual({
      nodeEnv: 'development',
      port: 4000,
      mongodbUri: 'mongodb://localhost:27017/loglens_test',
      redis: {
        url: 'redis://localhost:6379',
        keyPrefix: 'loglens:',
      },
      storage: {
        provider: 'redis',
        localDir: 'uploads',
        redisTtlSeconds: 3600,
      },
      worker: {
        retries: 3,
      },
      jwtSecret: 'super-secret',
      jwtExpiresIn: '15m',
      jwtRefreshExpiresDays: 7,
      corsOrigin: 'http://localhost:5173',
      maxUploadSizeMb: 10,
      logLevel: 'info',
      email: {
        provider: 'console',
        fromName: 'LogLens',
        fromAddress: 'noreply@loglens.dev',
        brevoApiKey: '',
      },
      otp: {
        expiresMinutes: 10,
        maxAttempts: 5,
        resendCooldownSeconds: 30,
      },
    });
  });

  it('requires BREVO_API_KEY when EMAIL_PROVIDER is brevo', () => {
    expect(() =>
      loadEnv({
        MONGODB_URI: 'mongodb://localhost:27017/loglens_test',
        JWT_SECRET: 'super-secret',
        EMAIL_PROVIDER: 'brevo',
      }),
    ).toThrow('BREVO_API_KEY is required when EMAIL_PROVIDER is set to brevo');

    const brevoConfig = loadEnv({
      MONGODB_URI: 'mongodb://localhost:27017/loglens_test',
      JWT_SECRET: 'super-secret',
      EMAIL_PROVIDER: 'brevo',
      BREVO_API_KEY: 'xkeysib-test-key',
    });
    expect(brevoConfig.email.provider).toBe('brevo');
    expect(brevoConfig.email.brevoApiKey).toBe('xkeysib-test-key');
  });

  it('throws a descriptive error when required variables are missing', () => {
    expect(() => loadEnv({})).toThrow('Invalid environment configuration');
  });
});
