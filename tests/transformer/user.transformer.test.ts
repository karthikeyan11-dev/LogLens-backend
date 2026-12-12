import { Types } from 'mongoose';

import { UserRole } from '../../src/constants/roles';
import { toUserProfileDto } from '../../src/transformer/user.transformer';

describe('user transformer', () => {
  it('maps SafeUserRecord to UserProfileDto without passwordHash', () => {
    const id = new Types.ObjectId();
    const createdAt = new Date('2026-01-01T00:00:00.000Z');
    const lastLoginAt = new Date('2026-01-02T12:00:00.000Z');

    const dto = toUserProfileDto({
      _id: id,
      email: 'dev@loglens.dev',
      name: 'Dev User',
      role: UserRole.USER,
      isActive: true,
      deactivatedAt: null,
      lastLoginAt,
      createdAt,
      updatedAt: createdAt,
    });

    expect(dto).toEqual({
      id: id.toString(),
      email: 'dev@loglens.dev',
      name: 'Dev User',
      role: UserRole.USER,
      isActive: true,
      lastLoginAt: '2026-01-02T12:00:00.000Z',
      createdAt: '2026-01-01T00:00:00.000Z',
    });

    const dtoNoLogin = toUserProfileDto({
      _id: id,
      email: 'dev@loglens.dev',
      name: 'Dev User',
      role: UserRole.USER,
      isActive: true,
      deactivatedAt: null,
      lastLoginAt: null,
      createdAt,
      updatedAt: createdAt,
    });
    expect(dtoNoLogin.lastLoginAt).toBeNull();
  });
});
