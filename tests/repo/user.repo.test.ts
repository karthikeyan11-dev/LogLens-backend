import { Types } from 'mongoose';

import { UserRole } from '../../src/constants/roles';
import {
  createUser,
  findUserByEmail,
  findUserById,
  findUserWithPasswordByEmail,
  updateLastLogin,
  updateUserPassword,
} from '../../src/repo/user.repo';

const mockUserModel = {
  findById: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
  updateOne: jest.fn(),
};

jest.mock('../../src/model/user.model', () => ({
  get UserModel() {
    return mockUserModel;
  },
}));

describe('user repo', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('findUserById queries by id', async () => {
    const exec = jest.fn().mockResolvedValue(null);
    const lean = jest.fn().mockReturnValue({ exec });
    mockUserModel.findById.mockReturnValue({ lean });

    const result = await findUserById('user-1');
    expect(result).toBeNull();
    expect(mockUserModel.findById).toHaveBeenCalledWith('user-1');
  });

  it('findUserByEmail normalizes email', async () => {
    const exec = jest.fn().mockResolvedValue(null);
    const lean = jest.fn().mockReturnValue({ exec });
    mockUserModel.findOne.mockReturnValue({ lean });

    await findUserByEmail('  TEST@Example.COM ');
    expect(mockUserModel.findOne).toHaveBeenCalledWith({ email: 'test@example.com' });
  });

  it('findUserWithPasswordByEmail selects +passwordHash', async () => {
    const exec = jest.fn().mockResolvedValue(null);
    const lean = jest.fn().mockReturnValue({ exec });
    const select = jest.fn().mockReturnValue({ lean });
    mockUserModel.findOne.mockReturnValue({ select });

    await findUserWithPasswordByEmail('TEST@Example.COM');
    expect(mockUserModel.findOne).toHaveBeenCalledWith({ email: 'test@example.com' });
    expect(select).toHaveBeenCalledWith('+passwordHash');
  });

  it('createUser persists normalized user and returns safe fields', async () => {
    const now = new Date();
    const id = new Types.ObjectId();
    mockUserModel.create.mockResolvedValue({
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
    });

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
    mockUserModel.updateOne.mockReturnValue({ exec });

    await updateLastLogin('user-1');
    expect(mockUserModel.updateOne).toHaveBeenCalledWith(
      { _id: 'user-1' },
      { $set: { lastLoginAt: expect.any(Date) } },
    );

    await updateUserPassword('user-1', 'new-hash');
    expect(mockUserModel.updateOne).toHaveBeenCalledWith(
      { _id: 'user-1' },
      { $set: { passwordHash: 'new-hash' } },
    );
  });
});
