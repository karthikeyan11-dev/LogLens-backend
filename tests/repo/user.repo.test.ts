import { Types } from 'mongoose';

import { UserRole } from '../../src/constants/roles';
import { UserModel } from '../../src/model/user.model';
import {
  createUser,
  findUserByEmail,
  findUserById,
  findUserWithPasswordByEmail,
  updateLastLogin,
  updateUserPassword,
} from '../../src/repo/user.repo';

describe('user repo', () => {
  it('findUserById queries by id', async () => {
    const exec = jest.fn().mockResolvedValue(null);
    const lean = jest.fn().mockReturnValue({ exec });
    jest.spyOn(UserModel, 'findById').mockReturnValue({ lean });

    const result = await findUserById('user-1');
    expect(result).toBeNull();
    expect(UserModel.findById).toHaveBeenCalledWith('user-1');
  });

  it('findUserByEmail normalizes email', async () => {
    const exec = jest.fn().mockResolvedValue(null);
    const lean = jest.fn().mockReturnValue({ exec });
    jest.spyOn(UserModel, 'findOne').mockReturnValue({ lean });

    await findUserByEmail('  TEST@Example.COM ');
    expect(UserModel.findOne).toHaveBeenCalledWith({ email: 'test@example.com' });
  });

  it('findUserWithPasswordByEmail selects +passwordHash', async () => {
    const exec = jest.fn().mockResolvedValue(null);
    const lean = jest.fn().mockReturnValue({ exec });
    const select = jest.fn().mockReturnValue({ lean });
    jest.spyOn(UserModel, 'findOne').mockReturnValue({ select });

    await findUserWithPasswordByEmail('TEST@Example.COM');
    expect(UserModel.findOne).toHaveBeenCalledWith({ email: 'test@example.com' });
    expect(select).toHaveBeenCalledWith('+passwordHash');
  });

  it('createUser persists normalized user and returns safe fields', async () => {
    const now = new Date();
    const id = new Types.ObjectId();
    jest.spyOn(UserModel, 'create').mockResolvedValue({
      _id: id,
      email: 'user@test.com',
      name: 'User',
      passwordHash: 'hashed',
      role: UserRole.USER,
      isActive: true,
      deactivatedAt: null,
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now,
    } as never);

    const created = await createUser({
      email: ' USER@test.com ',
      name: ' User ',
      passwordHash: 'hashed',
    });

    expect(created).toEqual({
      _id: id,
      email: 'user@test.com',
      name: 'User',
      role: UserRole.USER,
      isActive: true,
      deactivatedAt: null,
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now,
    });
    expect('passwordHash' in created).toBe(false);

    const adminCreated = await createUser({
      email: 'admin@test.com',
      name: 'Admin',
      passwordHash: 'hashed',
      role: UserRole.SUPER_ADMIN,
    });
    expect(adminCreated).toBeDefined();
  });

  it('updateLastLogin updates lastLoginAt', async () => {
    const exec = jest.fn().mockResolvedValue({});
    jest.spyOn(UserModel, 'updateOne').mockReturnValue({ exec });

    await updateLastLogin('user-1');
    expect(UserModel.updateOne).toHaveBeenCalledWith(
      { _id: 'user-1' },
      { $set: { lastLoginAt: expect.any(Date) } },
    );

    await updateUserPassword('user-1', 'new-hash');
    expect(UserModel.updateOne).toHaveBeenCalledWith(
      { _id: 'user-1' },
      { $set: { passwordHash: 'new-hash' } },
    );
  });
});
