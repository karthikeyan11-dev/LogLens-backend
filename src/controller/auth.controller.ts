import {
  checkEmailAvailabilityService,
  forgotPasswordService,
  getMeService,
  loginUserService,
  logoutUserService,
  refreshTokenService,
  registerUserService,
  resetPasswordService,
  sendSignupOtpService,
  verifyOtpService,
  verifySignupOtpService,
} from '../service/auth.service';
import type { TypedRequest } from '../types/api';
import type { TypedNext, TypedResponse } from '../types/express';
import { AppError } from '../utils/AppError';

export const checkEmail = async (
  req: TypedRequest['checkEmail'],
  res: TypedResponse<'checkEmail'>,
  next: TypedNext,
): Promise<void> => {
  try {
    const result = await checkEmailAvailabilityService(req.body);
    res.status(200).json(result);
  } catch (err: unknown) {
    next(err);
  }
};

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

export const refreshToken = async (
  req: TypedRequest['refreshToken'],
  res: TypedResponse<'refreshToken'>,
  next: TypedNext,
): Promise<void> => {
  try {
    const result = await refreshTokenService(req.body);
    res.status(200).json(result);
  } catch (err: unknown) {
    next(err);
  }
};

export const logoutUser = async (
  req: TypedRequest['logoutUser'],
  res: TypedResponse<'logoutUser'>,
  next: TypedNext,
): Promise<void> => {
  try {
    if (!req.authUser) {
      throw AppError.unauthorized('Authentication required');
    }
    const result = await logoutUserService(req.authUser.id, req.body);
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

export const forgotPassword = async (
  req: TypedRequest['forgotPassword'],
  res: TypedResponse<'forgotPassword'>,
  next: TypedNext,
): Promise<void> => {
  try {
    const result = await forgotPasswordService(req.body);
    res.status(200).json(result);
  } catch (err: unknown) {
    next(err);
  }
};

export const verifyOtp = async (
  req: TypedRequest['verifyOtp'],
  res: TypedResponse<'verifyOtp'>,
  next: TypedNext,
): Promise<void> => {
  try {
    const result = await verifyOtpService(req.body);
    res.status(200).json(result);
  } catch (err: unknown) {
    next(err);
  }
};

export const resetPassword = async (
  req: TypedRequest['resetPassword'],
  res: TypedResponse<'resetPassword'>,
  next: TypedNext,
): Promise<void> => {
  try {
    const result = await resetPasswordService(req.body);
    res.status(200).json(result);
  } catch (err: unknown) {
    next(err);
  }
};

export const sendSignupOtp = async (
  req: TypedRequest['sendSignupOtp'],
  res: TypedResponse<'sendSignupOtp'>,
  next: TypedNext,
): Promise<void> => {
  try {
    const result = await sendSignupOtpService(req.body);
    res.status(200).json(result);
  } catch (err: unknown) {
    next(err);
  }
};

export const verifySignupOtp = async (
  req: TypedRequest['verifySignupOtp'],
  res: TypedResponse<'verifySignupOtp'>,
  next: TypedNext,
): Promise<void> => {
  try {
    const result = await verifySignupOtpService(req.body);
    res.status(200).json(result);
  } catch (err: unknown) {
    next(err);
  }
};
