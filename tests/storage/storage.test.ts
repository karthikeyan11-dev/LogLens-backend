import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { env } from '../../src/config/env';
import {
  createStorageProvider,
  getStorageProvider,
  resetStorageProviderCache,
} from '../../src/storage';
import { LocalStorageProvider } from '../../src/storage/providers/LocalStorageProvider';
import { RedisStorageProvider } from '../../src/storage/providers/RedisStorageProvider';

const mockRedisClient = {
  set: jest.fn(),
  get: jest.fn(),
  exists: jest.fn(),
  del: jest.fn(),
};

jest.mock('../../src/config/redis', () => ({
  getRedisClient: () => mockRedisClient,
}));

describe('storage factory and providers', () => {
  afterEach(() => {
    resetStorageProviderCache();
    env.storage.provider = 'redis';
  });

  it('creates RedisStorageProvider by default and caches singleton', () => {
    const provider = getStorageProvider();
    expect(provider).toBeInstanceOf(RedisStorageProvider);
    expect(getStorageProvider()).toBe(provider);
  });

  it('creates LocalStorageProvider when STORAGE_PROVIDER=local', () => {
    env.storage.provider = 'local';
    expect(createStorageProvider()).toBeInstanceOf(LocalStorageProvider);
  });

  it('RedisStorageProvider uploads, checks, downloads, and deletes objects', async () => {
    mockRedisClient.set.mockResolvedValue('OK');
    mockRedisClient.exists.mockResolvedValueOnce(1).mockResolvedValueOnce(0);
    mockRedisClient.del.mockResolvedValue(1);
    const provider = new RedisStorageProvider(3600);
    const storagePath = provider.buildPath('../logs/app.log', '/logs/');
    expect(storagePath).toBe('logs/app.log');

    const body = Buffer.from('2026-12-13T10:00:00Z INFO ok');
    await provider.uploadObject(storagePath, body, 'text/plain');
    expect(mockRedisClient.set).toHaveBeenCalledWith(
      'storage:logs/app.log',
      JSON.stringify({
        contentType: 'text/plain',
        size: body.length,
        bodyBase64: body.toString('base64'),
      }),
      'EX',
      3600,
    );

    mockRedisClient.get.mockResolvedValueOnce(
      JSON.stringify({
        contentType: 'text/plain',
        size: body.length,
        bodyBase64: body.toString('base64'),
      }),
    );
    const downloaded = await provider.downloadObject(storagePath);
    expect(downloaded.toString('utf8')).toBe('2026-12-13T10:00:00Z INFO ok');

    mockRedisClient.get.mockResolvedValueOnce(null);
    await expect(provider.downloadObject(storagePath)).rejects.toThrow(
      'Stored log object not found or expired',
    );

    expect(await provider.objectExists(storagePath)).toBe(true);
    expect(await provider.objectExists(storagePath)).toBe(false);

    await provider.deleteObject(storagePath);
    expect(mockRedisClient.del).toHaveBeenCalledWith('storage:logs/app.log');
  });

  it('LocalStorageProvider stores, reads, checks, deletes, and blocks traversal', async () => {
    const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'loglens-storage-'));
    try {
      const provider = new LocalStorageProvider(tmpDir);
      const storagePath = provider.buildPath('../app.log', '/logs/');
      expect(storagePath).toBe('logs/app.log');

      await provider.uploadObject(storagePath, Buffer.from('hello'), 'text/plain');
      expect(await provider.objectExists(storagePath)).toBe(true);
      expect((await provider.downloadObject(storagePath)).toString('utf8')).toBe('hello');

      await provider.deleteObject(storagePath);
      expect(await provider.objectExists(storagePath)).toBe(false);
      await expect(provider.downloadObject(storagePath)).rejects.toThrow(
        'Stored log file not found',
      );

      await expect(
        provider.uploadObject('../../outside.log', Buffer.from('x'), 'text/plain'),
      ).rejects.toThrow('Invalid storage path');
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });
});
