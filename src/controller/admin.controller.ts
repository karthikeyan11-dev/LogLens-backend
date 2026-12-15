import { ADMIN_ERROR_MESSAGES } from '../constants/admin';
import {
  getAdminMetricsService,
  listAdminUsersService,
  updateAdminUserStatusService,
} from '../service/admin.service';
import type { TypedRequest } from '../types/api';
import type { TypedNext, TypedResponse } from '../types/express';
import { AppError } from '../utils/AppError';

export const listAdminUsers = async (
  req: TypedRequest['listAdminUsers'],
  res: TypedResponse<'listAdminUsers'>,
  next: TypedNext,
): Promise<void> => {
  try {
    if (!req.authUser) {
      throw AppError.unauthorized(ADMIN_ERROR_MESSAGES.AUTH_REQUIRED);
    }
    const result = await listAdminUsersService(req.query);
    res.status(200).json(result);
  } catch (err: unknown) {
    next(err);
  }
};

export const updateAdminUserStatus = async (
  req: TypedRequest['updateAdminUserStatus'],
  res: TypedResponse<'updateAdminUserStatus'>,
  next: TypedNext,
): Promise<void> => {
  try {
    if (!req.authUser) {
      throw AppError.unauthorized(ADMIN_ERROR_MESSAGES.AUTH_REQUIRED);
    }
    const result = await updateAdminUserStatusService(req.authUser.id, req.params.userId, req.body);
    res.status(200).json(result);
  } catch (err: unknown) {
    next(err);
  }
};

export const getAdminMetrics = async (
  req: TypedRequest['getAdminMetrics'],
  res: TypedResponse<'getAdminMetrics'>,
  next: TypedNext,
): Promise<void> => {
  try {
    if (!req.authUser) {
      throw AppError.unauthorized(ADMIN_ERROR_MESSAGES.AUTH_REQUIRED);
    }
    const result = await getAdminMetricsService();
    res.status(200).json(result);
  } catch (err: unknown) {
    next(err);
  }
};
