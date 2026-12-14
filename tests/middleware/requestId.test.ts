import express, { type NextFunction, type Request, type Response } from 'express';

import { requestId } from '../../src/middleware/requestId';

describe('requestId middleware', () => {
  it('generates a request id when header is missing', () => {
    const req = Object.assign(Object.create(express.request) as Request, { headers: {} });
    const setHeader = jest.fn();
    const res = Object.assign(Object.create(express.response) as Response, { setHeader });
    const next = jest.fn() as NextFunction;

    requestId(req, res, next);

    expect(typeof req.headers['x-request-id']).toBe('string');
    expect(setHeader).toHaveBeenCalledWith('X-Request-ID', req.headers['x-request-id']);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('preserves incoming x-request-id header', () => {
    const req = Object.assign(Object.create(express.request) as Request, {
      headers: { 'x-request-id': 'req-123' },
    });
    const setHeader = jest.fn();
    const res = Object.assign(Object.create(express.response) as Response, { setHeader });
    const next = jest.fn() as NextFunction;

    requestId(req, res, next);

    expect(req.headers['x-request-id']).toBe('req-123');
    expect(setHeader).toHaveBeenCalledWith('X-Request-ID', 'req-123');
    expect(next).toHaveBeenCalledTimes(1);
  });
});
