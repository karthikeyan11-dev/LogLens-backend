import { Types } from 'mongoose';

import { ADMIN_ERROR_MESSAGES } from '../../src/constants/admin';
import { UserRole } from '../../src/constants/roles';
import * as adminRepo from '../../src/repo/admin.repo';
import * as refreshSessionRepo from '../../src/repo/refreshSession.repo';
import * as userRepo from '../../src/repo/user.repo';
import {
  getAdminMetricsService,
  listAdminUsersService,
  updateAdminUserStatusService,
} from '../../src/service/admin.service';

jest.mock('../../src/repo/admin.repo');
jest.mock('../../src/repo/user.repo');
jest.mock('../../src/repo/refreshSession.repo');

describe('admin service', () => {
  const adminId = new Types.ObjectId().toString();
  const targetId = new Types.ObjectId();
  const now = new Date('2026-12-14T10:00:00.000Z');

  const baseUser: userRepo.SafeUserRecord = {
    _id: targetId,
    email: 'dev@loglens.dev',
    name: 'Dev User',
    role: UserRole.USER,
    isActive: true,
    deactivatedAt: null,
    lastLoginAt: null,
    createdAt: now,
    updatedAt: now,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('listAdminUsersService applies defaults, role mapping, and hasMore pagination', async () => {
    jest.mocked(adminRepo.findAdminUsers).mockResolvedValueOnce({
      items: [baseUser],
      total: 25,
    });

    const page1 = await listAdminUsersService({});
    expect(adminRepo.findAdminUsers).toHaveBeenCalledWith({
      page: 1,
      limit: 20,
      search: undefined,
      role: undefined,
      isActive: undefined,
      sortBy: 'createdAt',
      sortOrder: 'desc',
    });
    expect(page1.hasMore).toBe(true);
    expect(page1.items).toHaveLength(1);

    jest.mocked(adminRepo.findAdminUsers).mockResolvedValueOnce({
      items: [],
      total: 5,
    });
    const adminFiltered = await listAdminUsersService({
      page: 2,
      limit: 10,
      role: 'SUPER_ADMIN',
      isActive: true,
      sortBy: 'email',
      sortOrder: 'asc',
      search: 'admin',
    });
    expect(adminRepo.findAdminUsers).toHaveBeenLastCalledWith({
      page: 2,
      limit: 10,
      search: 'admin',
      role: UserRole.SUPER_ADMIN,
      isActive: true,
      sortBy: 'email',
      sortOrder: 'asc',
    });
    expect(adminFiltered.hasMore).toBe(false);

    jest.mocked(adminRepo.findAdminUsers).mockResolvedValueOnce({
      items: [baseUser],
      total: 1,
    });
    await listAdminUsersService({ role: 'USER' });
    expect(adminRepo.findAdminUsers).toHaveBeenLastCalledWith(
      expect.objectContaining({ role: UserRole.USER }),
    );
  });

  it('updateAdminUserStatusService enforces self-protection, super-admin protection, not-found, and session revocation', async () => {
    await expect(
      updateAdminUserStatusService(adminId, adminId, { isActive: false }),
    ).rejects.toThrow(ADMIN_ERROR_MESSAGES.SELF_STATUS_CHANGE_FORBIDDEN);

    jest.mocked(userRepo.findUserById).mockResolvedValueOnce(null);
    await expect(
      updateAdminUserStatusService(adminId, targetId.toString(), { isActive: false }),
    ).rejects.toThrow(ADMIN_ERROR_MESSAGES.USER_NOT_FOUND);

    jest.mocked(userRepo.findUserById).mockResolvedValueOnce({
      ...baseUser,
      role: UserRole.SUPER_ADMIN,
    });
    await expect(
      updateAdminUserStatusService(adminId, targetId.toString(), { isActive: false }),
    ).rejects.toThrow(ADMIN_ERROR_MESSAGES.SUPER_ADMIN_PROTECTED);

    jest.mocked(userRepo.findUserById).mockResolvedValueOnce(baseUser);
    jest.mocked(adminRepo.updateUserActiveStatus).mockResolvedValueOnce(null);
    await expect(
      updateAdminUserStatusService(adminId, targetId.toString(), { isActive: false }),
    ).rejects.toThrow(ADMIN_ERROR_MESSAGES.USER_NOT_FOUND);

    // Deactivate normal user -> revokes refresh sessions
    jest.mocked(userRepo.findUserById).mockResolvedValueOnce(baseUser);
    jest.mocked(adminRepo.updateUserActiveStatus).mockResolvedValueOnce({
      ...baseUser,
      isActive: false,
      deactivatedAt: now,
    });
    const deactivated = await updateAdminUserStatusService(adminId, targetId.toString(), {
      isActive: false,
    });
    expect(deactivated.isActive).toBe(false);
    expect(refreshSessionRepo.revokeAllRefreshSessionsForUser).toHaveBeenCalledWith(
      targetId.toString(),
    );

    // Re-activate user -> does not revoke sessions
    jest.mocked(userRepo.findUserById).mockResolvedValueOnce({ ...baseUser, isActive: false });
    jest.mocked(adminRepo.updateUserActiveStatus).mockResolvedValueOnce(baseUser);
    const reactivated = await updateAdminUserStatusService(adminId, targetId.toString(), {
      isActive: true,
    });
    expect(reactivated.isActive).toBe(true);
    expect(refreshSessionRepo.revokeAllRefreshSessionsForUser).toHaveBeenCalledTimes(1);
  });

  it('getAdminMetricsService returns aggregated platform metrics', async () => {
    const metrics = {
      users: { total: 2, active: 2, deactivated: 0, superAdmins: 1 },
      files: {
        total: 1,
        pending: 0,
        processing: 0,
        completed: 1,
        completedWithErrors: 0,
        failed: 0,
        totalSizeBytes: 100,
      },
      entries: { totalParsedEntries: 10, totalMalformedLines: 0, totalErrorGroups: 1 },
    };
    jest.mocked(adminRepo.getPlatformMetrics).mockResolvedValueOnce(metrics);
    await expect(getAdminMetricsService()).resolves.toEqual(metrics);
  });
});
