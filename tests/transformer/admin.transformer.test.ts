import { Types } from 'mongoose';

import { UserRole } from '../../src/constants/roles';
import { toAdminUserSummaryDto } from '../../src/transformer/admin.transformer';

describe('admin transformer', () => {
  it('maps SafeUserRecord to AdminUserSummaryDto without sensitive fields', () => {
    const id = new Types.ObjectId();
    const now = new Date('2026-12-14T10:00:00.000Z');
    const dto = toAdminUserSummaryDto({
      _id: id,
      email: 'dev@loglens.dev',
      name: 'Dev User',
      role: UserRole.USER,
      isActive: false,
      deactivatedAt: now,
      lastLoginAt: now,
      createdAt: now,
      updatedAt: now,
    });

    expect(dto).toEqual({
      id: id.toString(),
      email: 'dev@loglens.dev',
      name: 'Dev User',
      role: UserRole.USER,
      isActive: false,
      deactivatedAt: now.toISOString(),
      lastLoginAt: now.toISOString(),
      createdAt: now.toISOString(),
    });
    expect('passwordHash' in dto).toBe(false);

    const activeDto = toAdminUserSummaryDto({
      _id: id,
      email: 'active@loglens.dev',
      name: 'Active User',
      role: UserRole.SUPER_ADMIN,
      isActive: true,
      deactivatedAt: null,
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now,
    });
    expect(activeDto.deactivatedAt).toBeNull();
    expect(activeDto.lastLoginAt).toBeNull();
  });
});
