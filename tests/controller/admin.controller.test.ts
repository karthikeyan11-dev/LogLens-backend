import express from 'express';

import { UserRole } from '../../src/constants/roles';
import {
  getAdminMetrics,
  listAdminUsers,
  updateAdminUserStatus,
} from '../../src/controller/admin.controller';
import { roleRegistry } from '../../src/route';
import * as adminService from '../../src/service/admin.service';
import type { TypedRequest } from '../../src/types/api';
import type { TypedResponse } from '../../src/types/express';

jest.mock('../../src/service/admin.service');

const createRes = <T extends 'listAdminUsers' | 'updateAdminUserStatus' | 'getAdminMetrics'>(): {
  res: TypedResponse<T>;
  status: jest.Mock;
  json: jest.Mock;
} => {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const res = Object.assign(Object.create(express.response) as TypedResponse<T>, { status });
  return { res, status, json };
};

describe('admin controller & RBAC registry', () => {
  it('registers SUPER_ADMIN role requirement for all admin operations', () => {
    expect(roleRegistry.listAdminUsers).toEqual([UserRole.SUPER_ADMIN]);
    expect(roleRegistry.updateAdminUserStatus).toEqual([UserRole.SUPER_ADMIN]);
    expect(roleRegistry.getAdminMetrics).toEqual([UserRole.SUPER_ADMIN]);
  });

  it('listAdminUsers returns 200 and handles missing authUser or service errors', async () => {
    const payload = { items: [], page: 1, limit: 20, total: 0, hasMore: false };
    jest.mocked(adminService.listAdminUsersService).mockResolvedValueOnce(payload);
    const { res, status, json } = createRes<'listAdminUsers'>();
    const next = jest.fn();

    await listAdminUsers(
      { authUser: { id: 'a1' }, query: {} } as TypedRequest['listAdminUsers'],
      res,
      next,
    );
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(payload);

    await listAdminUsers({ query: {} } as TypedRequest['listAdminUsers'], res, next);
    expect(next).toHaveBeenCalledTimes(1);

    jest.mocked(adminService.listAdminUsersService).mockRejectedValueOnce(new Error('fail'));
    await listAdminUsers(
      { authUser: { id: 'a1' }, query: {} } as TypedRequest['listAdminUsers'],
      res,
      next,
    );
    expect(next).toHaveBeenCalledTimes(2);
  });

  it('updateAdminUserStatus returns 200 and handles missing authUser or service errors', async () => {
    const userSummary = {
      id: 'u1',
      email: 'dev@loglens.dev',
      name: 'Dev',
      role: UserRole.USER,
      isActive: false,
      deactivatedAt: '2026-12-14T10:00:00.000Z',
      lastLoginAt: null,
      createdAt: '2026-12-14T09:00:00.000Z',
    };
    jest.mocked(adminService.updateAdminUserStatusService).mockResolvedValueOnce(userSummary);
    const { res, status, json } = createRes<'updateAdminUserStatus'>();
    const next = jest.fn();

    await updateAdminUserStatus(
      {
        authUser: { id: 'a1' },
        params: { userId: 'u1' },
        body: { isActive: false },
      } as TypedRequest['updateAdminUserStatus'],
      res,
      next,
    );
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(userSummary);

    await updateAdminUserStatus(
      {
        params: { userId: 'u1' },
        body: { isActive: false },
      } as TypedRequest['updateAdminUserStatus'],
      res,
      next,
    );
    expect(next).toHaveBeenCalledTimes(1);

    jest.mocked(adminService.updateAdminUserStatusService).mockRejectedValueOnce(new Error('fail'));
    await updateAdminUserStatus(
      {
        authUser: { id: 'a1' },
        params: { userId: 'u1' },
        body: { isActive: false },
      } as TypedRequest['updateAdminUserStatus'],
      res,
      next,
    );
    expect(next).toHaveBeenCalledTimes(2);
  });

  it('getAdminMetrics returns 200 and handles missing authUser or service errors', async () => {
    const metrics = {
      users: { total: 1, active: 1, deactivated: 0, superAdmins: 1 },
      files: {
        total: 0,
        pending: 0,
        processing: 0,
        completed: 0,
        completedWithErrors: 0,
        failed: 0,
        totalSizeBytes: 0,
      },
      entries: { totalParsedEntries: 0, totalMalformedLines: 0, totalErrorGroups: 0 },
    };
    jest.mocked(adminService.getAdminMetricsService).mockResolvedValueOnce(metrics);
    const { res, status, json } = createRes<'getAdminMetrics'>();
    const next = jest.fn();

    await getAdminMetrics({ authUser: { id: 'a1' } } as TypedRequest['getAdminMetrics'], res, next);
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(metrics);

    await getAdminMetrics({} as TypedRequest['getAdminMetrics'], res, next);
    expect(next).toHaveBeenCalledTimes(1);

    jest.mocked(adminService.getAdminMetricsService).mockRejectedValueOnce(new Error('fail'));
    await getAdminMetrics({ authUser: { id: 'a1' } } as TypedRequest['getAdminMetrics'], res, next);
    expect(next).toHaveBeenCalledTimes(2);
  });
});
