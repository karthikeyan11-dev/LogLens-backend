import {
  connectRedis,
  createBullConnection,
  createRedisConnection,
  disconnectRedis,
  getRedisClient,
  redisRetryStrategy,
} from '../../src/config/redis';
import { REDIS_RETRY_BASE_DELAY_MS, REDIS_RETRY_MAX_DELAY_MS } from '../../src/constants/redis';
import { logger } from '../../src/utils/logger';

type MockRedisInstance = {
  status: string;
  on: jest.Mock;
  connect: jest.Mock;
  quit: jest.Mock;
  disconnect: jest.Mock;
  emitEvent: (event: string, ...args: unknown[]) => void;
};

const mockRedisCtor = jest.fn();

jest.mock('ioredis', () => ({
  __esModule: true,
  get default() {
    return mockRedisCtor;
  },
}));

describe('redis config', () => {
  const createMockRedisInstance = (status = 'wait'): MockRedisInstance => {
    const handlers: Record<string, ((...args: unknown[]) => void) | undefined> = {};
    const on = jest.fn((event: string, fn: (...args: unknown[]) => void) => {
      handlers[event] = fn;
    });
    return {
      status,
      on,
      connect: jest.fn().mockResolvedValue(undefined),
      quit: jest.fn().mockResolvedValue('OK'),
      disconnect: jest.fn(),
      emitEvent: (event: string, ...args: unknown[]) => {
        handlers[event]?.(...args);
      },
    };
  };

  beforeEach(async () => {
    await disconnectRedis();
    jest.clearAllMocks();
  });

  it('computes bounded retry delay and creates lazy BullMQ-compatible connections', () => {
    expect(redisRetryStrategy(1)).toBe(REDIS_RETRY_BASE_DELAY_MS);
    expect(redisRetryStrategy(100)).toBe(REDIS_RETRY_MAX_DELAY_MS);

    const mockDefault = createMockRedisInstance();
    mockRedisCtor.mockImplementationOnce(() => mockDefault);
    expect(createRedisConnection()).toBe(mockDefault);

    const mockInstance = createMockRedisInstance();
    mockRedisCtor.mockImplementationOnce(() => mockInstance);

    const conn = createRedisConnection({ db: 2 });
    expect(conn).toBe(mockInstance);
    expect(mockRedisCtor).toHaveBeenCalledWith(
      process.env.REDIS_URL,
      expect.objectContaining({
        lazyConnect: true,
        maxRetriesPerRequest: null,
        retryStrategy: redisRetryStrategy,
        db: 2,
      }),
    );

    const mockBull = createMockRedisInstance();
    mockRedisCtor.mockImplementationOnce(() => mockBull);
    expect(createBullConnection()).toBe(mockBull);
    expect(mockRedisCtor).toHaveBeenLastCalledWith(
      process.env.REDIS_URL,
      expect.objectContaining({
        maxRetriesPerRequest: null,
        retryStrategy: redisRetryStrategy,
      }),
    );
  });

  it('connects singleton client, registers listeners once, and handles lifecycle events', async () => {
    const mockInstance = createMockRedisInstance('wait');
    mockRedisCtor.mockImplementationOnce(() => mockInstance);

    const infoSpy = jest.spyOn(logger, 'info').mockImplementation(() => undefined);
    const warnSpy = jest.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const errorSpy = jest.spyOn(logger, 'error').mockImplementation(() => undefined);

    const client = getRedisClient();
    expect(getRedisClient()).toBe(client);

    await connectRedis();
    expect(mockInstance.connect).toHaveBeenCalledTimes(1);

    mockInstance.status = 'ready';
    await connectRedis();
    expect(mockInstance.connect).toHaveBeenCalledTimes(1);

    mockInstance.emitEvent('ready');
    expect(infoSpy).toHaveBeenCalled();

    mockInstance.emitEvent('reconnecting', 200);
    expect(warnSpy).toHaveBeenCalledWith({ delayMs: 200 }, 'Redis reconnecting');

    mockInstance.emitEvent('end');
    expect(warnSpy).toHaveBeenCalledWith('Redis connection closed');

    const err = new Error('redis down');
    mockInstance.emitEvent('error', err);
    expect(errorSpy).toHaveBeenCalledWith({ err }, 'Redis connection error');
  });

  it('disconnects cleanly and falls back to disconnect() when quit fails', async () => {
    await disconnectRedis();

    const mockInstance = createMockRedisInstance('ready');
    mockRedisCtor.mockImplementationOnce(() => mockInstance);
    getRedisClient();

    await disconnectRedis();
    expect(mockInstance.quit).toHaveBeenCalledTimes(1);

    const failingInstance = createMockRedisInstance('ready');
    failingInstance.quit.mockRejectedValueOnce(new Error('quit failed'));
    mockRedisCtor.mockImplementationOnce(() => failingInstance);
    const warnSpy = jest.spyOn(logger, 'warn').mockImplementation(() => undefined);

    getRedisClient();
    await disconnectRedis();
    expect(warnSpy).toHaveBeenCalled();
    expect(failingInstance.disconnect).toHaveBeenCalledTimes(1);
  });
});
