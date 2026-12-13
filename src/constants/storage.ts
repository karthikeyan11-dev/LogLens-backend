export const StorageProviderType = {
  REDIS: 'redis',
  LOCAL: 'local',
} as const;

export type StorageProviderType = (typeof StorageProviderType)[keyof typeof StorageProviderType];

export const REDIS_STORAGE_KEY_NS = 'storage:';
export const LOG_UPLOAD_DIRECTORY = 'logs';
