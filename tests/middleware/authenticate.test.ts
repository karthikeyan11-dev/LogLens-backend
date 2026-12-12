import type { Request } from 'express';
import { Types } from 'mongoose';

import { UserRole } from '../../src/constants/roles';
import { authenticate } from '../../src/middleware/authenticate';
import * as userRepo from '../../src/repo/user.repo';
import * as authService from '../../src/service/auth.service';
import { AppError } from '../../src/utils/AppError';

jest.mock('../../src/repo/user.repo');

describe('authenticate middleware', () => {
  it('rejects missing or non-Bearer authorization header', async () => {
    const req = { headers: {} } as unknown as Request;
    await expect(authenticate(req)).rejects.toThrow(AppError);

    const req2 = { headers: { authorization: 'Basic abc' } } as unknown as Request;
    await expect(authenticate(req2)).rejects.toThrow('Missing or invalid Authorization header');

    const req3 = { headers: { authorization: 'Bearer   ' } } as unknown as Request;
    await expect(authenticate(req3)).rejects.toThrow('Missing authentication token');
  });

  it('rejects when user no longer exists or is deactivated', async () => {
    jest.spyOn(authService, 'verifyAuthToken').mockReturnValue({
      sub: 'user-1',
      email: 'a@b.com',
      role: UserRole.USER,
    });
    jest.mocked(userRepo.findUserById).mockResolvedValueOnce(null);

    const req = { headers: { authorization: 'Bearer valid-token' } } as unknown as Request;
    await expect(authenticate(req)).rejects.toThrow('Authenticated user no longer exists');

    jest.mocked(userRepo.findUserById).mockResolvedValueOnce({
      _id: new Types.ObjectId(),
      email: 'a@b.com',
      name: 'A',
      role: UserRole.USER,
      isActive: false,
      deactivatedAt: new Date(),
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await expect(authenticate(req)).rejects.toThrow('Account is deactivated');
  });

  it('attaches authUser for valid active user', async () => {
    const id = new Types.ObjectId();
    jest.spyOn(authService, 'verifyAuthToken').mockReturnValue({
      sub: id.toString(),
      email: 'a@b.com',
      role: UserRole.USER,
    });
    jest.mocked(userRepo.findUserById).mockResolvedValueOnce({
      _id: id,
      email: 'a@b.com',
      name: 'A',
      role: UserRole.USER,
      isActive: true,
      deactivatedAt: null,
      lastLoginAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const req = { headers: { authorization: 'Bearer valid-token' } } as unknown as Request;
    await authenticate(req);

    expect(req.authUser).toEqual({
      id: id.toString(),
      email: 'a@b.com',
      role: UserRole.USER,
      isActive: true,
    });
  });
});
