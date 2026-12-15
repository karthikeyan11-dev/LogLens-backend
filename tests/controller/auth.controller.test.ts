import express from 'express';

import { UserRole } from '../../src/constants/roles';
import {
  checkEmail,
  forgotPassword,
  getMe,
  loginUser,
  logoutUser,
  refreshToken,
  registerUser,
  resetPassword,
  sendSignupOtp,
  verifyOtp,
  verifySignupOtp,
} from '../../src/controller/auth.controller';
import * as authService from '../../src/service/auth.service';
import type { TypedRequest } from '../../src/types/api';
import type { TypedResponse } from '../../src/types/express';

jest.mock('../../src/service/auth.service');

const createRes = <
  T extends
    | 'checkEmail'
    | 'registerUser'
    | 'loginUser'
    | 'refreshToken'
    | 'logoutUser'
    | 'getMe'
    | 'forgotPassword'
    | 'verifyOtp'
    | 'sendSignupOtp'
    | 'verifySignupOtp'
    | 'resetPassword',
>(): {
  res: TypedResponse<T>;
  status: jest.Mock;
  json: jest.Mock;
} => {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const res = Object.assign(Object.create(express.response) as TypedResponse<T>, { status });
  return { res, status, json };
};

describe('auth controller', () => {
  const authResult = {
    token: 'jwt-token',
    refreshToken: 'refresh-token',
    user: {
      id: 'u1',
      email: 'dev@loglens.dev',
      name: 'Dev',
      role: UserRole.USER,
      isActive: true,
      lastLoginAt: null,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  };

  it('registerUser returns 201 and forwards errors', async () => {
    jest.mocked(authService.registerUserService).mockResolvedValueOnce(authResult);
    const { res, status, json } = createRes<'registerUser'>();
    const next = jest.fn();

    await registerUser(
      {
        body: { email: 'dev@loglens.dev', name: 'Dev', password: 'Password123!' },
      } as TypedRequest['registerUser'],
      res,
      next,
    );
    expect(status).toHaveBeenCalledWith(201);
    expect(json).toHaveBeenCalledWith(authResult);

    jest.mocked(authService.registerUserService).mockRejectedValueOnce(new Error('fail'));
    await registerUser(
      {
        body: { email: 'dev@loglens.dev', name: 'Dev', password: 'Password123!' },
      } as TypedRequest['registerUser'],
      res,
      next,
    );
    expect(next).toHaveBeenCalled();
  });

  it('loginUser returns 200 and forwards errors', async () => {
    jest.mocked(authService.loginUserService).mockResolvedValueOnce(authResult);
    const { res, status, json } = createRes<'loginUser'>();
    const next = jest.fn();

    await loginUser(
      { body: { email: 'dev@loglens.dev', password: 'Password123!' } } as TypedRequest['loginUser'],
      res,
      next,
    );
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(authResult);

    jest.mocked(authService.loginUserService).mockRejectedValueOnce(new Error('fail'));
    await loginUser(
      { body: { email: 'dev@loglens.dev', password: 'Password123!' } } as TypedRequest['loginUser'],
      res,
      next,
    );
    expect(next).toHaveBeenCalled();
  });

  it('getMe returns 200 and handles missing authUser or service errors', async () => {
    jest.mocked(authService.getMeService).mockResolvedValueOnce(authResult.user);
    const { res, status, json } = createRes<'getMe'>();
    const next = jest.fn();

    await getMe(
      {
        authUser: { id: 'u1', email: 'dev@loglens.dev', role: UserRole.USER },
      } as TypedRequest['getMe'],
      res,
      next,
    );
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(authResult.user);

    await getMe({} as TypedRequest['getMe'], res, next);
    expect(next).toHaveBeenCalled();
  });

  it('forgotPassword returns 200 and forwards errors', async () => {
    const msg = { message: 'Sent' };
    jest.mocked(authService.forgotPasswordService).mockResolvedValueOnce(msg);
    const { res, status, json } = createRes<'forgotPassword'>();
    const next = jest.fn();

    await forgotPassword(
      { body: { email: 'dev@loglens.dev' } } as TypedRequest['forgotPassword'],
      res,
      next,
    );
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(msg);

    jest.mocked(authService.forgotPasswordService).mockRejectedValueOnce(new Error('fail'));
    await forgotPassword(
      { body: { email: 'dev@loglens.dev' } } as TypedRequest['forgotPassword'],
      res,
      next,
    );
    expect(next).toHaveBeenCalled();
  });

  it('verifyOtp returns 200 and forwards errors', async () => {
    const msg = { message: 'Verified', resetToken: 'a'.repeat(64) };
    jest.mocked(authService.verifyOtpService).mockResolvedValueOnce(msg);
    const { res, status, json } = createRes<'verifyOtp'>();
    const next = jest.fn();

    await verifyOtp(
      { body: { email: 'dev@loglens.dev', otp: '123456' } } as TypedRequest['verifyOtp'],
      res,
      next,
    );
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(msg);

    jest.mocked(authService.verifyOtpService).mockRejectedValueOnce(new Error('fail'));
    await verifyOtp(
      { body: { email: 'dev@loglens.dev', otp: '123456' } } as TypedRequest['verifyOtp'],
      res,
      next,
    );
    expect(next).toHaveBeenCalled();
  });

  it('resetPassword returns 200 and forwards errors', async () => {
    const msg = { message: 'Updated' };
    jest.mocked(authService.resetPasswordService).mockResolvedValueOnce(msg);
    const { res, status, json } = createRes<'resetPassword'>();
    const next = jest.fn();

    await resetPassword(
      {
        body: { resetToken: 'a'.repeat(64), newPassword: 'NewPassword123!' },
      } as TypedRequest['resetPassword'],
      res,
      next,
    );
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(msg);

    jest.mocked(authService.resetPasswordService).mockRejectedValueOnce(new Error('fail'));
    await resetPassword(
      {
        body: { resetToken: 'a'.repeat(64), newPassword: 'NewPassword123!' },
      } as TypedRequest['resetPassword'],
      res,
      next,
    );
    expect(next).toHaveBeenCalled();
  });

  it('checkEmail returns 200 and forwards errors', async () => {
    const msg = { message: 'Email is available' };
    jest.mocked(authService.checkEmailAvailabilityService).mockResolvedValueOnce(msg);
    const { res, status, json } = createRes<'checkEmail'>();
    const next = jest.fn();

    await checkEmail(
      { body: { email: 'new@loglens.dev' } } as TypedRequest['checkEmail'],
      res,
      next,
    );
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(msg);

    jest.mocked(authService.checkEmailAvailabilityService).mockRejectedValueOnce(new Error('fail'));
    await checkEmail(
      { body: { email: 'new@loglens.dev' } } as TypedRequest['checkEmail'],
      res,
      next,
    );
    expect(next).toHaveBeenCalled();
  });

  it('refreshToken returns 200 and forwards errors', async () => {
    jest.mocked(authService.refreshTokenService).mockResolvedValueOnce(authResult);
    const { res, status, json } = createRes<'refreshToken'>();
    const next = jest.fn();

    await refreshToken(
      { body: { refreshToken: 'refresh-token' } } as TypedRequest['refreshToken'],
      res,
      next,
    );
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(authResult);

    jest.mocked(authService.refreshTokenService).mockRejectedValueOnce(new Error('fail'));
    await refreshToken(
      { body: { refreshToken: 'refresh-token' } } as TypedRequest['refreshToken'],
      res,
      next,
    );
    expect(next).toHaveBeenCalled();
  });

  it('logoutUser returns 200 and handles missing authUser or service errors', async () => {
    const msg = { message: 'Logged out successfully' };
    jest.mocked(authService.logoutUserService).mockResolvedValueOnce(msg);
    const { res, status, json } = createRes<'logoutUser'>();
    const next = jest.fn();

    await logoutUser(
      { authUser: { id: 'u1' }, body: { refreshToken: 'r1' } } as TypedRequest['logoutUser'],
      res,
      next,
    );
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(msg);

    await logoutUser({ body: {} } as TypedRequest['logoutUser'], res, next);
    expect(next).toHaveBeenCalled();

    jest.mocked(authService.logoutUserService).mockRejectedValueOnce(new Error('fail'));
    await logoutUser({ authUser: { id: 'u1' }, body: {} } as TypedRequest['logoutUser'], res, next);
    expect(next).toHaveBeenCalledTimes(2);
  });

  it('sendSignupOtp returns 200 and forwards errors', async () => {
    const msg = { message: 'Verification code sent to your email.' };
    jest.mocked(authService.sendSignupOtpService).mockResolvedValueOnce(msg);
    const { res, status, json } = createRes<'sendSignupOtp'>();
    const next = jest.fn();

    await sendSignupOtp(
      { body: { name: 'Dev', email: 'dev@loglens.dev' } } as TypedRequest['sendSignupOtp'],
      res,
      next,
    );
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(msg);

    jest.mocked(authService.sendSignupOtpService).mockRejectedValueOnce(new Error('fail'));
    await sendSignupOtp(
      { body: { name: 'Dev', email: 'dev@loglens.dev' } } as TypedRequest['sendSignupOtp'],
      res,
      next,
    );
    expect(next).toHaveBeenCalled();
  });

  it('verifySignupOtp returns 200 and forwards errors', async () => {
    const msg = { message: 'Verified', verificationToken: 'b'.repeat(64) };
    jest.mocked(authService.verifySignupOtpService).mockResolvedValueOnce(msg);
    const { res, status, json } = createRes<'verifySignupOtp'>();
    const next = jest.fn();

    await verifySignupOtp(
      { body: { email: 'dev@loglens.dev', otp: '123456' } } as TypedRequest['verifySignupOtp'],
      res,
      next,
    );
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(msg);

    jest.mocked(authService.verifySignupOtpService).mockRejectedValueOnce(new Error('fail'));
    await verifySignupOtp(
      { body: { email: 'dev@loglens.dev', otp: '123456' } } as TypedRequest['verifySignupOtp'],
      res,
      next,
    );
    expect(next).toHaveBeenCalled();
  });
});
