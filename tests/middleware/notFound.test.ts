import type { NextFunction, Request, Response } from 'express';

import { notFound } from '../../src/middleware/notFound';
import { AppError } from '../../src/utils/AppError';

describe('notFound middleware', () => {
  it('forwards a 404 AppError to next', () => {
    const req = { method: 'GET', originalUrl: '/api/missing' } as unknown as Request;
    const res = {} as unknown as Response;
    const next = jest.fn() as NextFunction;

    notFound(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    const err = (next as jest.Mock).mock.calls[0][0] as AppError;
    expect(err).toBeInstanceOf(AppError);
    expect(err.statusCode).toBe(404);
    expect(err.message).toContain('/api/missing');
  });
});
