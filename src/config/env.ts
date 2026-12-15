import { z } from 'zod';

export type EmailProviderType = 'brevo' | 'console';
export type StorageProviderName = 'redis' | 'local';

export type AppEnv = {
  nodeEnv: 'development' | 'production' | 'test';
  port: number;
  mongodbUri: string;
  redis: {
    url: string;
    keyPrefix: string;
  };
  storage: {
    provider: StorageProviderName;
    localDir: string;
    redisTtlSeconds: number;
  };
  worker: {
    retries: number;
  };
  jwtSecret: string;
  jwtExpiresIn: string;
  jwtRefreshExpiresDays: number;
  corsOrigin: string;
  maxUploadSizeMb: number;
  logLevel: 'fatal' | 'error' | 'warn' | 'info' | 'debug' | 'trace' | 'silent';
  email: {
    provider: EmailProviderType;
    fromName: string;
    fromAddress: string;
    brevoApiKey: string;
  };
  otp: {
    expiresMinutes: number;
    maxAttempts: number;
    resendCooldownSeconds: number;
  };
};

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
    REDIS_URL: z.string().min(1).default('redis://localhost:6379'),
    REDIS_KEY_PREFIX: z.string().default('loglens:'),
    STORAGE_PROVIDER: z.enum(['redis', 'local']).default('redis'),
    STORAGE_LOCAL_DIR: z.string().min(1).default('uploads'),
    REDIS_LOG_TTL_SECONDS: z.coerce.number().int().positive().default(3600),
    WORKER_RETRIES: z.coerce.number().int().positive().max(10).default(3),
    JWT_SECRET: z.string().min(1, 'JWT_SECRET is required'),
    JWT_EXPIRES_IN: z.string().min(1).default('15m'),
    JWT_REFRESH_EXPIRES_DAYS: z.coerce.number().int().min(1).max(90).default(7),
    CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
    MAX_UPLOAD_SIZE_MB: z.coerce.number().positive().default(10),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    EMAIL_PROVIDER: z.enum(['brevo', 'console']).default('console'),
    EMAIL_FROM_NAME: z.string().min(1).default('LogLens'),
    EMAIL_FROM_ADDRESS: z.string().email().default('noreply@loglens.dev'),
    BREVO_API_KEY: z.string().optional().default(''),
    OTP_EXPIRES_MINUTES: z.coerce.number().int().positive().max(60).default(10),
    OTP_MAX_ATTEMPTS: z.coerce.number().int().positive().max(20).default(5),
    OTP_RESEND_COOLDOWN_SECONDS: z.coerce.number().int().nonnegative().max(300).default(30),
  })
  .superRefine((data, ctx) => {
    if (data.EMAIL_PROVIDER === 'brevo' && data.BREVO_API_KEY.trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['BREVO_API_KEY'],
        message: 'BREVO_API_KEY is required when EMAIL_PROVIDER is set to brevo',
      });
    }
  });

export const loadEnv = (source: NodeJS.ProcessEnv = process.env): AppEnv => {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  return {
    nodeEnv: parsed.data.NODE_ENV,
    port: parsed.data.PORT,
    mongodbUri: parsed.data.MONGODB_URI,
    redis: {
      url: parsed.data.REDIS_URL,
      keyPrefix: parsed.data.REDIS_KEY_PREFIX,
    },
    storage: {
      provider: parsed.data.STORAGE_PROVIDER,
      localDir: parsed.data.STORAGE_LOCAL_DIR,
      redisTtlSeconds: parsed.data.REDIS_LOG_TTL_SECONDS,
    },
    worker: {
      retries: parsed.data.WORKER_RETRIES,
    },
    jwtSecret: parsed.data.JWT_SECRET,
    jwtExpiresIn: parsed.data.JWT_EXPIRES_IN,
    jwtRefreshExpiresDays: parsed.data.JWT_REFRESH_EXPIRES_DAYS,
    corsOrigin: parsed.data.CORS_ORIGIN,
    maxUploadSizeMb: parsed.data.MAX_UPLOAD_SIZE_MB,
    logLevel: parsed.data.LOG_LEVEL,
    email: {
      provider: parsed.data.EMAIL_PROVIDER,
      fromName: parsed.data.EMAIL_FROM_NAME,
      fromAddress: parsed.data.EMAIL_FROM_ADDRESS,
      brevoApiKey: parsed.data.BREVO_API_KEY,
    },
    otp: {
      expiresMinutes: parsed.data.OTP_EXPIRES_MINUTES,
      maxAttempts: parsed.data.OTP_MAX_ATTEMPTS,
      resendCooldownSeconds: parsed.data.OTP_RESEND_COOLDOWN_SECONDS,
    },
  };
};

export const env: AppEnv = loadEnv();
