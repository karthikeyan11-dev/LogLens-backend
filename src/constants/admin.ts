import { ProcessingStatus } from './log';

export const ADMIN_USERS_DEFAULT_PAGE = 1;
export const ADMIN_USERS_DEFAULT_LIMIT = 20;
export const ADMIN_USERS_ALLOWED_LIMITS = [10, 20, 50] as const;

export const ADMIN_USER_SORT_FIELDS = {
  CREATED_AT: 'createdAt',
  NAME: 'name',
  EMAIL: 'email',
  LAST_LOGIN_AT: 'lastLoginAt',
} as const;

export type AdminUserSortField =
  (typeof ADMIN_USER_SORT_FIELDS)[keyof typeof ADMIN_USER_SORT_FIELDS];

export const ADMIN_ERROR_MESSAGES = {
  AUTH_REQUIRED: 'Authentication required',
  USER_NOT_FOUND: 'User not found',
  SELF_STATUS_CHANGE_FORBIDDEN: 'You cannot change your own account activation status',
  SUPER_ADMIN_PROTECTED: 'Super Admin accounts cannot be deactivated or modified via this endpoint',
  INVALID_LIMIT: 'Invalid pagination limit; allowed values are 10, 20, or 50',
} as const;

export const ADMIN_PROCESSING_STATUS_KEYS: Record<ProcessingStatus, string> = {
  [ProcessingStatus.PENDING]: 'pending',
  [ProcessingStatus.PROCESSING]: 'processing',
  [ProcessingStatus.COMPLETED]: 'completed',
  [ProcessingStatus.COMPLETED_WITH_ERRORS]: 'completedWithErrors',
  [ProcessingStatus.FAILED]: 'failed',
};
