import type { NextFunction, Request, Response } from 'express';

import { requestId } from '../../src/middleware/requestId';

describe('requestId middleware', () => {
  it('generates a request id when header is missing', () => {
    const req = { headers: {} } as unknown as Request;
    const setHeader = jest.fn();
    const res = { setHeader } as unknown as Response;
    const next = jest.fn() as NextFunction;

    requestId(req, res, next);

    expect(typeof req.headers['x-request-id']).toBe('string');
    expect(setHeader).toHaveBeenCalledWith('X-Request-ID', req.headers['x-request-id']);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('preserves incoming x-request-id header', () => {
    const req = { headers: { 'x-request-id': 'req-123' } } as unknown as Request;
    const setHeader = jest.fn();
    const res = { setHeader } as unknown as Response;
    const next = jest.fn() as NextFunction;

    requestId(req, res, next);

    expect(req.headers['x-request-id']).toBe('req-123');
    expect(setHeader).toHaveBeenCalledWith('X-Request-ID', 'req-123');
    expect(next).toHaveBeenCalledTimes(1);
  });
});
