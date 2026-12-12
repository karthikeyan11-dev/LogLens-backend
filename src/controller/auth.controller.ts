import { getMeService, loginUserService, registerUserService } from '../service/auth.service';
import type { TypedRequest } from '../types/api';
import type { TypedNext, TypedResponse } from '../types/express';
import { AppError } from '../utils/AppError';

export const registerUser = async (
  req: TypedRequest['registerUser'],
  res: TypedResponse<'registerUser'>,
  next: TypedNext,
): Promise<void> => {
  try {
    const result = await registerUserService(req.body);
    res.status(201).json(result);
  } catch (err: unknown) {
    next(err);
  }
};

export const loginUser = async (
  req: TypedRequest['loginUser'],
  res: TypedResponse<'loginUser'>,
  next: TypedNext,
): Promise<void> => {
  try {
    const result = await loginUserService(req.body);
    res.status(200).json(result);
  } catch (err: unknown) {
    next(err);
  }
};

export const getMe = async (
  req: TypedRequest['getMe'],
  res: TypedResponse<'getMe'>,
  next: TypedNext,
): Promise<void> => {
  try {
    if (!req.authUser) {
      throw AppError.unauthorized('Authentication required');
    }
    const profile = await getMeService(req.authUser.id);
    res.status(200).json(profile);
  } catch (err: unknown) {
    next(err);
  }
};
