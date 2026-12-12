import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';

import { UserRole } from '../../src/constants/roles';
import * as userRepo from '../../src/repo/user.repo';
import {
  getMeService,
  loginUserService,
  registerUserService,
  signAuthToken,
  verifyAuthToken,
} from '../../src/service/auth.service';
import { AppError } from '../../src/utils/AppError';

jest.mock('../../src/repo/user.repo');

describe('auth service', () => {
  const now = new Date('2026-01-01T00:00:00.000Z');
  const baseUser: userRepo.SafeUserRecord = {
    _id: new Types.ObjectId(),
    email: 'dev@loglens.dev',
    name: 'Dev User',
    role: UserRole.USER,
    isActive: true,
    deactivatedAt: null,
    lastLoginAt: null,
    createdAt: now,
    updatedAt: now,
  };

  it('signs and verifies valid JWT tokens and rejects invalid payloads', () => {
    const token = signAuthToken({
      sub: baseUser._id.toString(),
      email: baseUser.email,
      role: UserRole.USER,
    });
    expect(verifyAuthToken(token)).toEqual({
      sub: baseUser._id.toString(),
      email: baseUser.email,
      role: UserRole.USER,
    });

    const adminToken = signAuthToken({
      sub: baseUser._id.toString(),
      email: 'admin@loglens.dev',
      role: UserRole.SUPER_ADMIN,
    });
    expect(verifyAuthToken(adminToken).role).toBe(UserRole.SUPER_ADMIN);

    const badPayloadToken = jwt.sign({ email: 'a@b.com', role: 'INVALID' }, 'test_jwt_secret');
    expect(() => verifyAuthToken(badPayloadToken)).toThrow(AppError);
    expect(() => verifyAuthToken('not-a-jwt')).toThrow('Invalid or expired authentication token');
  });

  it('registers a new USER with trimmed name and rejects duplicate emails', async () => {
    jest.mocked(userRepo.findUserByEmail).mockResolvedValueOnce(null);
    jest.mocked(userRepo.createUser).mockResolvedValueOnce(baseUser);

    const res = await registerUserService({
      email: 'Dev@LogLens.dev',
      name: '  Dev User  ',
      password: 'Password123!',
    });

    expect(userRepo.createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'dev@loglens.dev',
        name: 'Dev User',
        role: UserRole.USER,
      }),
    );
    expect(res.user.role).toBe(UserRole.USER);
    expect(typeof res.token).toBe('string');
    expect('passwordHash' in res.user).toBe(false);

    jest.mocked(userRepo.findUserByEmail).mockResolvedValueOnce(baseUser);
    await expect(
      registerUserService({
        email: 'dev@loglens.dev',
        name: 'Dev User',
        password: 'Password123!',
      }),
    ).rejects.toThrow('Email is already registered');
  });

  it('validates normalized name (rejects empty, whitespace-only, too short, and too long)', async () => {
    await expect(
      registerUserService({
        email: 'dev@loglens.dev',
        name: '',
        password: 'Password123!',
      }),
    ).rejects.toThrow('Name cannot be empty or whitespace-only');

    await expect(
      registerUserService({
        email: 'dev@loglens.dev',
        name: '   \t\n  ',
        password: 'Password123!',
      }),
    ).rejects.toThrow('Name cannot be empty or whitespace-only');

    await expect(
      registerUserService({
        email: 'dev@loglens.dev',
        name: ' A ',
        password: 'Password123!',
      }),
    ).rejects.toThrow('Name must be between 2 and 120 characters');

    await expect(
      registerUserService({
        email: 'dev@loglens.dev',
        name: 'a'.repeat(121),
        password: 'Password123!',
      }),
    ).rejects.toThrow('Name must be between 2 and 120 characters');
  });

  it('enforces password min length and 72 UTF-8 byte bcrypt limit without truncation', async () => {
    await expect(
      registerUserService({
        email: 'dev@loglens.dev',
        name: 'Dev User',
        password: 'short',
      }),
    ).rejects.toThrow('Password must be at least 8 characters long');

    const exact72Bytes = 'a'.repeat(72);
    jest.mocked(userRepo.findUserByEmail).mockResolvedValueOnce(null);
    jest.mocked(userRepo.createUser).mockResolvedValueOnce(baseUser);
    const okRes = await registerUserService({
      email: 'dev@loglens.dev',
      name: 'Dev User',
      password: exact72Bytes,
    });
    expect(okRes.user.email).toBe(baseUser.email);

    // Shares the exact same first 72 bytes as exact72Bytes — must be rejected, not truncated.
    await expect(
      registerUserService({
        email: 'dev@loglens.dev',
        name: 'Dev User',
        password: `${exact72Bytes}b`,
      }),
    ).rejects.toThrow('Password must not exceed 72 UTF-8 bytes');

    // Multibyte Unicode: 25 emojis = 25 characters (< 72 chars) but 100 UTF-8 bytes (> 72 bytes).
    await expect(
      registerUserService({
        email: 'dev@loglens.dev',
        name: 'Dev User',
        password: '😀'.repeat(25),
      }),
    ).rejects.toThrow('Password must not exceed 72 UTF-8 bytes');
  });

  it('logs in active user, rejects invalid credentials, and blocks deactivated accounts', async () => {
    const passwordHash = await bcrypt.hash('Password123!', 4);

    jest.mocked(userRepo.findUserWithPasswordByEmail).mockResolvedValueOnce(null);
    await expect(loginUserService({ email: 'missing@loglens.dev', password: 'x' })).rejects.toThrow(
      'Invalid email or password',
    );

    jest.mocked(userRepo.findUserWithPasswordByEmail).mockResolvedValueOnce({
      ...baseUser,
      passwordHash,
    });
    await expect(
      loginUserService({ email: 'dev@loglens.dev', password: 'wrong-password' }),
    ).rejects.toThrow('Invalid email or password');

    jest.mocked(userRepo.findUserWithPasswordByEmail).mockResolvedValueOnce({
      ...baseUser,
      isActive: false,
      passwordHash,
    });
    await expect(
      loginUserService({ email: 'dev@loglens.dev', password: 'Password123!' }),
    ).rejects.toThrow('Account is deactivated');

    jest.mocked(userRepo.findUserWithPasswordByEmail).mockResolvedValueOnce({
      ...baseUser,
      passwordHash,
    });
    jest.mocked(userRepo.updateLastLogin).mockResolvedValueOnce();
    const res = await loginUserService({ email: 'dev@loglens.dev', password: 'Password123!' });
    expect(res.user.email).toBe(baseUser.email);
    expect(typeof res.token).toBe('string');
  });

  it('enforces 72 UTF-8 byte limit on login without leaking account existence', async () => {
    const exact72Bytes = 'p'.repeat(72);
    const hash72 = await bcrypt.hash(exact72Bytes, 4);

    jest.mocked(userRepo.findUserWithPasswordByEmail).mockResolvedValueOnce({
      ...baseUser,
      passwordHash: hash72,
    });
    jest.mocked(userRepo.updateLastLogin).mockResolvedValueOnce();

    const okRes = await loginUserService({ email: 'dev@loglens.dev', password: exact72Bytes });
    expect(okRes.user.email).toBe(baseUser.email);

    // Same 72-byte prefix with an extra suffix must be rejected with generic 401 before DB lookup.
    await expect(
      loginUserService({ email: 'dev@loglens.dev', password: `${exact72Bytes}x` }),
    ).rejects.toThrow('Invalid email or password');
    expect(userRepo.findUserWithPasswordByEmail).toHaveBeenCalledTimes(1);

    // Multibyte Unicode exceeding 72 UTF-8 bytes must also be rejected with generic 401.
    await expect(
      loginUserService({ email: 'dev@loglens.dev', password: '😀'.repeat(25) }),
    ).rejects.toThrow('Invalid email or password');
    expect(userRepo.findUserWithPasswordByEmail).toHaveBeenCalledTimes(1);
  });

  it('getMeService returns profile or throws for missing/deactivated user', async () => {
    jest.mocked(userRepo.findUserById).mockResolvedValueOnce(null);
    await expect(getMeService('missing')).rejects.toThrow('User not found');

    jest.mocked(userRepo.findUserById).mockResolvedValueOnce({ ...baseUser, isActive: false });
    await expect(getMeService(baseUser._id.toString())).rejects.toThrow('Account is deactivated');

    jest.mocked(userRepo.findUserById).mockResolvedValueOnce(baseUser);
    const profile = await getMeService(baseUser._id.toString());
    expect(profile.email).toBe(baseUser.email);
  });
});
