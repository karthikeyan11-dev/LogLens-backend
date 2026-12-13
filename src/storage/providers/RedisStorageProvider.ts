import path from 'node:path';

import { getRedisClient } from '../../config/redis';
import { REDIS_STORAGE_KEY_NS } from '../../constants/storage';
import { AppError } from '../../utils/AppError';
import type { StorageProvider } from '../StorageProvider';

type StoredRedisObject = {
  readonly contentType: string;
  readonly size: number;
  readonly bodyBase64: string;
};

export class RedisStorageProvider implements StorageProvider {
  public constructor(private readonly ttlSeconds: number) {}

  public buildPath(fileName: string, directory: string): string {
    const safeName = path.basename(fileName).trim();
    const safeDir = directory.replace(/^\/+|\/+$/g, '');
    return `${safeDir}/${safeName}`;
  }

  public async uploadObject(storagePath: string, body: Buffer, contentType: string): Promise<void> {
    const client = getRedisClient();
    const payload: StoredRedisObject = {
      contentType,
      size: body.length,
      bodyBase64: body.toString('base64'),
    };
    await client.set(this.toRedisKey(storagePath), JSON.stringify(payload), 'EX', this.ttlSeconds);
  }

  public async downloadObject(storagePath: string): Promise<Buffer> {
    const client = getRedisClient();
    const raw = await client.get(this.toRedisKey(storagePath));
    if (!raw) {
      throw AppError.notFound('Stored log object not found or expired');
    }
    const parsed = JSON.parse(raw) as StoredRedisObject;
    return Buffer.from(parsed.bodyBase64, 'base64');
  }

  public async objectExists(storagePath: string): Promise<boolean> {
    const client = getRedisClient();
    const count = await client.exists(this.toRedisKey(storagePath));
    return count > 0;
  }

  public async deleteObject(storagePath: string): Promise<void> {
    const client = getRedisClient();
    await client.del(this.toRedisKey(storagePath));
  }

  private toRedisKey(storagePath: string): string {
    return `${REDIS_STORAGE_KEY_NS}${storagePath}`;
  }
}
