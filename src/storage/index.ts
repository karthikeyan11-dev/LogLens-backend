import { env } from '../config/env';
import { StorageProviderType } from '../constants/storage';
import { LocalStorageProvider } from './providers/LocalStorageProvider';
import { RedisStorageProvider } from './providers/RedisStorageProvider';
import type { StorageProvider } from './StorageProvider';

let cachedProvider: StorageProvider | null = null;

export const createStorageProvider = (): StorageProvider => {
  switch (env.storage.provider) {
    case StorageProviderType.REDIS:
      return new RedisStorageProvider(env.storage.redisTtlSeconds);
    case StorageProviderType.LOCAL:
      return new LocalStorageProvider(env.storage.localDir);
  }
};

export const getStorageProvider = (): StorageProvider => {
  cachedProvider ??= createStorageProvider();
  return cachedProvider;
};

export const resetStorageProviderCache = (): void => {
  cachedProvider = null;
};
