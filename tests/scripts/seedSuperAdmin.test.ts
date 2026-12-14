import { Types } from 'mongoose';

import * as database from '../../src/config/database';
import { UserRole } from '../../src/constants/roles';
import * as userRepo from '../../src/repo/user.repo';
import { seedSuperAdmin } from '../../src/scripts/seedSuperAdmin';

jest.mock('../../src/config/database');
jest.mock('../../src/repo/user.repo');

describe('seedSuperAdmin', () => {
  const validEnv: NodeJS.ProcessEnv = {
    SUPER_ADMIN_EMAIL: 'Admin@LogLens.dev',
    SUPER_ADMIN_PASSWORD: 'StrongPassword123!',
    SUPER_ADMIN_NAME: 'Platform Admin',
  };

  beforeEach(() => {
    jest.mocked(database.connectDatabase).mockResolvedValue();
    jest.mocked(database.disconnectDatabase).mockResolvedValue();
  });

  it('throws when required env vars are missing or password exceeds 72 UTF-8 bytes', async () => {
    const prevEmail = process.env.SUPER_ADMIN_EMAIL;
    const prevPassword = process.env.SUPER_ADMIN_PASSWORD;
    delete process.env.SUPER_ADMIN_EMAIL;
    delete process.env.SUPER_ADMIN_PASSWORD;
    try {
      await expect(seedSuperAdmin()).rejects.toThrow('Provide SUPER_ADMIN_EMAIL');
    } finally {
      if (prevEmail !== undefined) process.env.SUPER_ADMIN_EMAIL = prevEmail;
      if (prevPassword !== undefined) process.env.SUPER_ADMIN_PASSWORD = prevPassword;
    }
    await expect(seedSuperAdmin({})).rejects.toThrow('Provide SUPER_ADMIN_EMAIL');
    expect(database.connectDatabase).not.toHaveBeenCalled();

    await expect(
      seedSuperAdmin({
        ...validEnv,
        SUPER_ADMIN_PASSWORD: 'a'.repeat(73),
      }),
    ).rejects.toThrow('72 UTF-8 bytes');
    expect(database.connectDatabase).not.toHaveBeenCalled();
  });

  it('creates a new SUPER_ADMIN user and disconnects in finally', async () => {
    const now = new Date();
    jest.mocked(userRepo.findUserByEmail).mockResolvedValueOnce(null);
    jest.mocked(userRepo.createUser).mockResolvedValueOnce({
      _id: new Types.ObjectId(),
      email: 'admin@loglens.dev',
      name: 'Platform Admin',
      role: UserRole.SUPER_ADMIN,
      isActive: true,
      deactivatedAt: null,
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now,
    });

    const outcome = await seedSuperAdmin(validEnv);

    expect(outcome).toBe('created');
    expect(database.connectDatabase).toHaveBeenCalledTimes(1);
    expect(userRepo.createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'admin@loglens.dev',
        name: 'Platform Admin',
        role: UserRole.SUPER_ADMIN,
      }),
    );
    expect(database.disconnectDatabase).toHaveBeenCalledTimes(1);
  });

  it('skips when existing account is already SUPER_ADMIN and disconnects', async () => {
    const now = new Date();
    jest.mocked(userRepo.findUserByEmail).mockResolvedValueOnce({
      _id: new Types.ObjectId(),
      email: 'admin@loglens.dev',
      name: 'Platform Admin',
      role: UserRole.SUPER_ADMIN,
      isActive: true,
      deactivatedAt: null,
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now,
    });

    const outcome = await seedSuperAdmin(validEnv);

    expect(outcome).toBe('skipped');
    expect(userRepo.createUser).not.toHaveBeenCalled();
    expect(database.disconnectDatabase).toHaveBeenCalledTimes(1);
  });

  it('fails explicitly and never promotes when existing account has USER role', async () => {
    const now = new Date();
    jest.mocked(userRepo.findUserByEmail).mockResolvedValueOnce({
      _id: new Types.ObjectId(),
      email: 'admin@loglens.dev',
      name: 'Normal User',
      role: UserRole.USER,
      isActive: true,
      deactivatedAt: null,
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now,
    });

    await expect(seedSuperAdmin(validEnv)).rejects.toThrow(
      'Cannot seed Super Admin: account for "admin@loglens.dev" already exists with role "USER"',
    );
    expect(userRepo.createUser).not.toHaveBeenCalled();
    expect(database.disconnectDatabase).toHaveBeenCalledTimes(1);
  });
});
