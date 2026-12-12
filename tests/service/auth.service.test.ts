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

  it('registers a new USER and rejects duplicate emails', async () => {
    jest.mocked(userRepo.findUserByEmail).mockResolvedValueOnce(null);
    jest.mocked(userRepo.createUser).mockResolvedValueOnce(baseUser);

    const res = await registerUserService({
      email: 'Dev@LogLens.dev',
      name: 'Dev User',
      password: 'Password123!',
    });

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
