import type { Request } from 'express';

import { findUserById } from '../repo/user.repo';
import { verifyAuthToken } from '../service/auth.service';
import { AppError } from '../utils/AppError';

export const authenticate = async (req: Request): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    throw AppError.unauthorized('Missing or invalid Authorization header');
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    throw AppError.unauthorized('Missing authentication token');
  }

  const payload = verifyAuthToken(token);
  const user = await findUserById(payload.sub);
  if (!user) {
    throw AppError.unauthorized('Authenticated user no longer exists');
  }
  if (!user.isActive) {
    throw AppError.forbidden('Account is deactivated');
  }

  req.authUser = {
    id: user._id.toString(),
    email: user.email,
    role: user.role,
    isActive: user.isActive,
  };
};
