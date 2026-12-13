import type { NextFunction, Request, Response } from 'express';

import type { ErrorResponseDto } from '../dto/common/common.dto';
import { AppError } from '../utils/AppError';
import { logger } from '../utils/logger';

type OpenApiValidatorError = {
  status: number;
  message: string;
  errors: { path: string; message: string }[];
};

const isOpenApiValidatorError = (err: unknown): err is OpenApiValidatorError =>
  typeof err === 'object' &&
  err !== null &&
  'status' in err &&
  typeof (err as Record<string, unknown>).status === 'number' &&
  'errors' in err &&
  Array.isArray((err as Record<string, unknown>).errors);

const isMongoDuplicateKeyError = (err: unknown): boolean =>
  typeof err === 'object' &&
  err !== null &&
  'code' in err &&
  (err as Record<string, unknown>).code === 11000;

type MulterLikeError = {
  name: string;
  code: string;
  message: string;
};

const isMulterError = (err: unknown): err is MulterLikeError =>
  typeof err === 'object' &&
  err !== null &&
  'name' in err &&
  (err as Record<string, unknown>).name === 'MulterError' &&
  'code' in err &&
  typeof (err as Record<string, unknown>).code === 'string';

export const errorHandler = (
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void => {
  const reqId = req.headers['x-request-id'] as string | undefined;

  if (err instanceof AppError) {
    logger.warn({ requestId: reqId, statusCode: err.statusCode }, err.message);
    const body: ErrorResponseDto = {
      statusCode: err.statusCode,
      message: err.message,
      ...(err.errors.length > 0 && { errors: err.errors }),
    };
    res.status(err.statusCode).json(body);
    return;
  }

  if (isOpenApiValidatorError(err)) {
    logger.warn({ requestId: reqId, statusCode: err.status, errors: err.errors }, err.message);
    const body: ErrorResponseDto = {
      statusCode: err.status,
      message: err.message,
      errors: err.errors.map((e) => (e.path ? `${e.path}: ${e.message}` : e.message)),
    };
    res.status(err.status).json(body);
    return;
  }

  if (isMulterError(err)) {
    const statusCode = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    const message =
      err.code === 'LIMIT_FILE_SIZE' ? 'Uploaded file exceeds maximum allowed size' : err.message;
    logger.warn({ requestId: reqId, statusCode, code: err.code }, message);
    const body: ErrorResponseDto = { statusCode, message };
    res.status(statusCode).json(body);
    return;
  }

  if (isMongoDuplicateKeyError(err)) {
    logger.warn({ requestId: reqId }, 'Duplicate key conflict');
    const body: ErrorResponseDto = {
      statusCode: 409,
      message: 'A record with these details already exists',
    };
    res.status(409).json(body);
    return;
  }

  logger.error({ requestId: reqId, err }, 'Unhandled internal error');
  const body: ErrorResponseDto = {
    statusCode: 500,
    message: 'Internal server error',
  };
  res.status(500).json(body);
};
