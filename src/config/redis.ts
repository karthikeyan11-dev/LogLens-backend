import Redis from 'ioredis';

import { REDIS_RETRY_BASE_DELAY_MS, REDIS_RETRY_MAX_DELAY_MS } from '../constants/redis';
import { logger } from '../utils/logger';
import { env } from './env';

export type RedisConnectionOverrides = {
  readonly keyPrefix?: string;
  readonly db?: number;
};

let sharedClient: Redis | null = null;

export const redisRetryStrategy = (times: number): number =>
  Math.min(times * REDIS_RETRY_BASE_DELAY_MS, REDIS_RETRY_MAX_DELAY_MS);

export const createRedisConnection = (overrides: RedisConnectionOverrides = {}): Redis =>
  new Redis(env.redis.url, {
    lazyConnect: true,
    maxRetriesPerRequest: null,
    retryStrategy: redisRetryStrategy,
    ...(overrides.keyPrefix !== undefined ? { keyPrefix: overrides.keyPrefix } : {}),
    ...(overrides.db !== undefined ? { db: overrides.db } : {}),
  });

// BullMQ workers use blocking commands and manage their own key prefixing.
export const createBullConnection = (): Redis =>
  new Redis(env.redis.url, {
    maxRetriesPerRequest: null,
    retryStrategy: redisRetryStrategy,
  });

const registerRedisListeners = (client: Redis): void => {
  client.on('ready', () => {
    logger.info({ prefix: env.redis.keyPrefix }, 'Redis connected successfully');
  });

  client.on('reconnecting', (delayMs: number) => {
    logger.warn({ delayMs }, 'Redis reconnecting');
  });

  client.on('end', () => {
    logger.warn('Redis connection closed');
  });

  client.on('error', (error: unknown) => {
    logger.error({ err: error }, 'Redis connection error');
  });
};

export const getRedisClient = (): Redis => {
  if (!sharedClient) {
    sharedClient = createRedisConnection({ keyPrefix: env.redis.keyPrefix });
    registerRedisListeners(sharedClient);
  }
  return sharedClient;
};

export const connectRedis = async (): Promise<void> => {
  const client = getRedisClient();
  if (client.status === 'wait') {
    await client.connect();
  }
};

export const disconnectRedis = async (): Promise<void> => {
  if (!sharedClient) {
    return;
  }

  const client = sharedClient;
  sharedClient = null;

  try {
    await client.quit();
  } catch (err: unknown) {
    logger.warn({ err }, 'Redis quit failed, forcing disconnect');
    client.disconnect();
  }
};
