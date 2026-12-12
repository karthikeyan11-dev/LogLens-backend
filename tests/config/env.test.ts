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
      jwtSecret: 'super-secret',
      jwtExpiresIn: '1d',
      corsOrigin: 'http://localhost:5173',
      maxUploadSizeMb: 10,
      logLevel: 'info',
    });
  });

  it('throws a descriptive error when required variables are missing', () => {
    expect(() => loadEnv({})).toThrow('Invalid environment configuration');
  });
});
