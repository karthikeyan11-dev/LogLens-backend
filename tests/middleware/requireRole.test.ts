import express, { type NextFunction, type Request, type Response } from 'express';

import { UserRole } from '../../src/constants/roles';
import { requireRole } from '../../src/middleware/requireRole';
import type { AppError } from '../../src/utils/AppError';

describe('requireRole middleware', () => {
  const res = Object.create(express.response) as Response;

  it('returns 401 when authUser is missing', () => {
    const req = Object.create(express.request) as Request;
    const next = jest.fn() as NextFunction;

    requireRole(UserRole.SUPER_ADMIN)(req, res, next);

    const err = (next as jest.Mock).mock.calls[0][0] as AppError;
    expect(err.statusCode).toBe(401);
  });

  it('returns 403 when user role is not allowed', () => {
    const req = Object.assign(Object.create(express.request) as Request, {
      authUser: { id: '1', email: 'u@test.com', role: UserRole.USER, isActive: true },
    });
    const next = jest.fn() as NextFunction;

    requireRole(UserRole.SUPER_ADMIN)(req, res, next);

    const err = (next as jest.Mock).mock.calls[0][0] as AppError;
    expect(err.statusCode).toBe(403);
  });

  it('calls next without error when role matches', () => {
    const req = Object.assign(Object.create(express.request) as Request, {
      authUser: { id: '1', email: 'admin@test.com', role: UserRole.SUPER_ADMIN, isActive: true },
    });
    const next = jest.fn() as NextFunction;

    requireRole(UserRole.SUPER_ADMIN)(req, res, next);

    expect(next).toHaveBeenCalledWith();
  });
});
