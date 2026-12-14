import {
  ADMIN_ERROR_MESSAGES,
  ADMIN_USER_SORT_FIELDS,
  ADMIN_USERS_DEFAULT_LIMIT,
  ADMIN_USERS_DEFAULT_PAGE,
  type AdminUserSortField,
} from '../constants/admin';
import { UserRole } from '../constants/roles';
import type {
  AdminMetricsResponseDto,
  AdminUserListResponseDto,
  AdminUserSummaryDto,
  UpdateUserStatusRequestDto,
} from '../dto/admin/admin.dto';
import { findAdminUsers, getPlatformMetrics, updateUserActiveStatus } from '../repo/admin.repo';
import { revokeAllRefreshSessionsForUser } from '../repo/refreshSession.repo';
import { findUserById } from '../repo/user.repo';
import { toAdminUserSummaryDto } from '../transformer/admin.transformer';
import { AppError } from '../utils/AppError';
import { logger } from '../utils/logger';

export type ListAdminUsersInput = {
  readonly page?: number | undefined;
  readonly limit?: number | undefined;
  readonly search?: string | undefined;
  readonly role?: 'USER' | 'SUPER_ADMIN' | undefined;
  readonly isActive?: boolean | undefined;
  readonly sortBy?: AdminUserSortField | undefined;
  readonly sortOrder?: 'asc' | 'desc' | undefined;
};

export const listAdminUsersService = async (
  input: ListAdminUsersInput,
): Promise<AdminUserListResponseDto> => {
  const page = input.page ?? ADMIN_USERS_DEFAULT_PAGE;
  const limit = input.limit ?? ADMIN_USERS_DEFAULT_LIMIT;
  const sortBy = input.sortBy ?? ADMIN_USER_SORT_FIELDS.CREATED_AT;
  const sortOrder = input.sortOrder ?? 'desc';
  const role =
    input.role === 'SUPER_ADMIN'
      ? UserRole.SUPER_ADMIN
      : input.role === 'USER'
        ? UserRole.USER
        : undefined;

  const { items, total } = await findAdminUsers({
    page,
    limit,
    search: input.search,
    role,
    isActive: input.isActive,
    sortBy,
    sortOrder,
  });

  return {
    items: items.map(toAdminUserSummaryDto),
    page,
    limit,
    total,
    hasMore: page * limit < total,
  };
};

export const updateAdminUserStatusService = async (
  actingAdminId: string,
  targetUserId: string,
  input: UpdateUserStatusRequestDto,
): Promise<AdminUserSummaryDto> => {
  if (actingAdminId === targetUserId) {
    throw AppError.badRequest(ADMIN_ERROR_MESSAGES.SELF_STATUS_CHANGE_FORBIDDEN);
  }

  const targetUser = await findUserById(targetUserId);
  if (!targetUser) {
    throw AppError.notFound(ADMIN_ERROR_MESSAGES.USER_NOT_FOUND);
  }

  if (targetUser.role === UserRole.SUPER_ADMIN) {
    throw AppError.forbidden(ADMIN_ERROR_MESSAGES.SUPER_ADMIN_PROTECTED);
  }

  const updated = await updateUserActiveStatus(targetUserId, input.isActive, actingAdminId);
  if (!updated) {
    throw AppError.notFound(ADMIN_ERROR_MESSAGES.USER_NOT_FOUND);
  }

  if (!input.isActive) {
    await revokeAllRefreshSessionsForUser(targetUserId);
  }

  logger.info(
    { adminId: actingAdminId, targetUserId, isActive: input.isActive },
    'Super Admin updated user activation status',
  );

  return toAdminUserSummaryDto(updated);
};

export const getAdminMetricsService = async (): Promise<AdminMetricsResponseDto> =>
  getPlatformMetrics();
