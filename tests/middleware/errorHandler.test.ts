import express, { type NextFunction, type Request, type Response } from 'express';

import { errorHandler } from '../../src/middleware/errorHandler';
import { AppError } from '../../src/utils/AppError';

const createMockRes = (): { res: Response; status: jest.Mock; json: jest.Mock } => {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const res = Object.assign(Object.create(express.response) as Response, { status });
  return { res, status, json };
};

describe('errorHandler middleware', () => {
  const req = Object.assign(Object.create(express.request) as Request, {
    headers: { 'x-request-id': 'req-1' },
  });
  const next = jest.fn() as NextFunction;

  it('handles AppError with and without errors array', () => {
    const { res, status, json } = createMockRes();
    errorHandler(AppError.badRequest('Bad input', ['email invalid']), req, res, next);
    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith({
      statusCode: 400,
      message: 'Bad input',
      errors: ['email invalid'],
    });

    const mock2 = createMockRes();
    errorHandler(AppError.unauthorized('Denied'), req, mock2.res, next);
    expect(mock2.status).toHaveBeenCalledWith(401);
    expect(mock2.json).toHaveBeenCalledWith({ statusCode: 401, message: 'Denied' });
  });

  it('handles OpenApiValidatorError', () => {
    const { res, status, json } = createMockRes();
    errorHandler(
      {
        status: 400,
        message: 'Bad Request',
        errors: [
          { path: '.body.email', message: 'must match format "email"' },
          { path: '', message: 'unknown error' },
        ],
      },
      req,
      res,
      next,
    );
    expect(status).toHaveBeenCalledWith(400);
    expect(json).toHaveBeenCalledWith({
      statusCode: 400,
      message: 'Bad Request',
      errors: ['.body.email: must match format "email"', 'unknown error'],
    });
  });

  it('handles Multer file size and upload errors', () => {
    const { res, status, json } = createMockRes();
    errorHandler(
      { name: 'MulterError', code: 'LIMIT_FILE_SIZE', message: 'File too large' },
      req,
      res,
      next,
    );
    expect(status).toHaveBeenCalledWith(413);
    expect(json).toHaveBeenCalledWith({
      statusCode: 413,
      message: 'Uploaded file exceeds maximum allowed size',
    });

    const mock2 = createMockRes();
    errorHandler(
      { name: 'MulterError', code: 'LIMIT_UNEXPECTED_FILE', message: 'Unexpected field' },
      req,
      mock2.res,
      next,
    );
    expect(mock2.status).toHaveBeenCalledWith(400);
    expect(mock2.json).toHaveBeenCalledWith({
      statusCode: 400,
      message: 'Unexpected field',
    });
  });

  it('handles Mongo duplicate key error (code 11000)', () => {
    const { res, status, json } = createMockRes();
    errorHandler({ code: 11000 }, req, res, next);
    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith({
      statusCode: 409,
      message: 'A record with these details already exists',
    });
  });

  it('returns generic 500 for unknown errors without leaking details', () => {
    const { res, status, json } = createMockRes();
    errorHandler(new Error('sensitive db stack'), req, res, next);
    expect(status).toHaveBeenCalledWith(500);
    expect(json).toHaveBeenCalledWith({
      statusCode: 500,
      message: 'Internal server error',
    });
  });
});
