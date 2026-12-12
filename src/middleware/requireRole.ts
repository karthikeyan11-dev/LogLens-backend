import type { NextFunction, Request, RequestHandler, Response } from 'express';

import type { UserRole } from '../constants/roles';
import { AppError } from '../utils/AppError';

export const requireRole = (...allowedRoles: UserRole[]): RequestHandler => {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const authUser = req.authUser;
    if (!authUser) {
      next(AppError.unauthorized('Authentication required'));
      return;
    }

    if (!allowedRoles.includes(authUser.role)) {
      next(AppError.forbidden('Insufficient permissions'));
      return;
    }

    next();
  };
};
