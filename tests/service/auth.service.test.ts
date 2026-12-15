import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';

import { env } from '../../src/config/env';
import { OtpPurpose } from '../../src/constants/otp';
import { UserRole } from '../../src/constants/roles';
import * as otpRepo from '../../src/repo/otp.repo';
import * as refreshSessionRepo from '../../src/repo/refreshSession.repo';
import * as userRepo from '../../src/repo/user.repo';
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
  signAuthToken,
  verifyAuthToken,
  verifyOtpService,
  verifySignupOtpService,
} from '../../src/service/auth.service';
import * as emailService from '../../src/service/email.service';
import { AppError } from '../../src/utils/AppError';
import * as otpUtils from '../../src/utils/otp';

jest.mock('../../src/repo/user.repo');
jest.mock('../../src/repo/otp.repo');
jest.mock('../../src/repo/refreshSession.repo');
jest.mock('../../src/service/email.service');

describe('auth service', () => {
  const now = new Date('2026-01-01T00:00:00.000Z');
  const baseUser: userRepo.SafeUserRecord = {
    _id: new Types.ObjectId(),
    email: 'dev@loglens.dev',
    name: 'Dev User',
    role: UserRole.USER,
    isActive: true,
    deactivatedAt: null,
    lastLoginAt: null,
    createdAt: now,
    updatedAt: now,
  };

  it('signs and verifies valid JWT tokens and rejects invalid payloads', () => {
    const token = signAuthToken({
      sub: baseUser._id.toString(),
      email: baseUser.email,
      role: UserRole.USER,
    });
    expect(verifyAuthToken(token)).toEqual({
      sub: baseUser._id.toString(),
      email: baseUser.email,
      role: UserRole.USER,
    });

    const adminToken = signAuthToken({
      sub: baseUser._id.toString(),
      email: 'admin@loglens.dev',
      role: UserRole.SUPER_ADMIN,
    });
    expect(verifyAuthToken(adminToken).role).toBe(UserRole.SUPER_ADMIN);

    const badPayloadToken = jwt.sign({ email: 'a@b.com', role: 'INVALID' }, 'test_jwt_secret');
    expect(() => verifyAuthToken(badPayloadToken)).toThrow(AppError);
    expect(() => verifyAuthToken('not-a-jwt')).toThrow('Invalid or expired authentication token');
  });

  it('registers a new USER with valid verificationToken, trimmed name, and rejects duplicate or unverified emails', async () => {
    const verificationToken = 'v'.repeat(64);
    jest.mocked(userRepo.findUserByEmail).mockResolvedValueOnce(null);
    jest.mocked(otpRepo.consumeResetTokenAtomically).mockResolvedValueOnce({
      _id: new Types.ObjectId(),
      email: 'dev@loglens.dev',
      otpHash: 'h',
      purpose: OtpPurpose.SIGNUP_VERIFICATION,
      expiresAt: new Date(Date.now() + 60_000),
      attempts: 0,
      verifiedAt: new Date(),
      resetTokenHash: null,
      resetTokenExpiresAt: null,
      usedAt: new Date(),
      createdAt: new Date(),
    });
    jest.mocked(userRepo.createUser).mockResolvedValueOnce(baseUser);

    const res = await registerUserService({
      email: 'Dev@LogLens.dev',
      name: '  Dev User  ',
      password: 'Password123!',
      verificationToken,
    });

    expect(userRepo.createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        email: 'dev@loglens.dev',
        name: 'Dev User',
        role: UserRole.USER,
      }),
    );
    expect(emailService.enqueueWelcomeEmail).toHaveBeenCalledTimes(1);
    expect(res.user.role).toBe(UserRole.USER);
    expect(typeof res.token).toBe('string');
    expect('passwordHash' in res.user).toBe(false);

    jest.mocked(userRepo.findUserByEmail).mockResolvedValueOnce(baseUser);
    await expect(
      registerUserService({
        email: 'dev@loglens.dev',
        name: 'Dev User',
        password: 'Password123!',
        verificationToken,
      }),
    ).rejects.toThrow('Email is already registered');

    jest.mocked(userRepo.findUserByEmail).mockResolvedValueOnce(null);
    jest.mocked(otpRepo.consumeResetTokenAtomically).mockResolvedValueOnce(null);
    await expect(
      registerUserService({
        email: 'dev@loglens.dev',
        name: 'Dev User',
        password: 'Password123!',
        verificationToken,
      }),
    ).rejects.toThrow('Invalid or expired email verification token');
  });

  it('validates normalized name (rejects empty, whitespace-only, too short, and too long)', async () => {
    await expect(
      registerUserService({
        email: 'dev@loglens.dev',
        name: '',
        password: 'Password123!',
        verificationToken: 'v'.repeat(64),
      }),
    ).rejects.toThrow('Name cannot be empty or whitespace-only');

    await expect(
      registerUserService({
        email: 'dev@loglens.dev',
        name: '   \t\n  ',
        password: 'Password123!',
        verificationToken: 'v'.repeat(64),
      }),
    ).rejects.toThrow('Name cannot be empty or whitespace-only');

    await expect(
      registerUserService({
        email: 'dev@loglens.dev',
        name: ' A ',
        password: 'Password123!',
        verificationToken: 'v'.repeat(64),
      }),
    ).rejects.toThrow('Name must be between 2 and 120 characters');

    await expect(
      registerUserService({
        email: 'dev@loglens.dev',
        name: 'a'.repeat(121),
        password: 'Password123!',
        verificationToken: 'v'.repeat(64),
      }),
    ).rejects.toThrow('Name must be between 2 and 120 characters');
  });

  it('enforces password min length and 72 UTF-8 byte bcrypt limit without truncation', async () => {
    await expect(
      registerUserService({
        email: 'dev@loglens.dev',
        name: 'Dev User',
        password: 'short',
        verificationToken: 'v'.repeat(64),
      }),
    ).rejects.toThrow('Password must be at least 8 characters long');

    const exact72Bytes = 'a'.repeat(72);
    jest.mocked(userRepo.findUserByEmail).mockResolvedValueOnce(null);
    jest.mocked(otpRepo.consumeResetTokenAtomically).mockResolvedValueOnce({
      _id: new Types.ObjectId(),
      email: 'dev@loglens.dev',
      otpHash: 'h',
      purpose: OtpPurpose.SIGNUP_VERIFICATION,
      expiresAt: new Date(Date.now() + 60_000),
      attempts: 0,
      verifiedAt: new Date(),
      resetTokenHash: null,
      resetTokenExpiresAt: null,
      usedAt: new Date(),
      createdAt: new Date(),
    });
    jest.mocked(userRepo.createUser).mockResolvedValueOnce(baseUser);
    const okRes = await registerUserService({
      email: 'dev@loglens.dev',
      name: 'Dev User',
      password: exact72Bytes,
      verificationToken: 'v'.repeat(64),
    });
    expect(okRes.user.email).toBe(baseUser.email);

    // Shares the exact same first 72 bytes as exact72Bytes — must be rejected, not truncated.
    await expect(
      registerUserService({
        email: 'dev@loglens.dev',
        name: 'Dev User',
        password: `${exact72Bytes}b`,
        verificationToken: 'v'.repeat(64),
      }),
    ).rejects.toThrow('Password must not exceed 72 UTF-8 bytes');

    // Multibyte Unicode: 25 emojis = 25 characters (< 72 chars) but 100 UTF-8 bytes (> 72 bytes).
    await expect(
      registerUserService({
        email: 'dev@loglens.dev',
        name: 'Dev User',
        password: '😀'.repeat(25),
        verificationToken: 'v'.repeat(64),
      }),
    ).rejects.toThrow('Password must not exceed 72 UTF-8 bytes');
  });

  it('logs in active user, rejects invalid credentials, and blocks deactivated accounts', async () => {
    const passwordHash = await bcrypt.hash('Password123!', 4);

    jest.mocked(userRepo.findUserWithPasswordByEmail).mockResolvedValueOnce(null);
    await expect(loginUserService({ email: 'missing@loglens.dev', password: 'x' })).rejects.toThrow(
      'Invalid email or password',
    );

    jest.mocked(userRepo.findUserWithPasswordByEmail).mockResolvedValueOnce({
      ...baseUser,
      passwordHash,
    });
    await expect(
      loginUserService({ email: 'dev@loglens.dev', password: 'wrong-password' }),
    ).rejects.toThrow('Invalid email or password');

    jest.mocked(userRepo.findUserWithPasswordByEmail).mockResolvedValueOnce({
      ...baseUser,
      isActive: false,
      passwordHash,
    });
    await expect(
      loginUserService({ email: 'dev@loglens.dev', password: 'Password123!' }),
    ).rejects.toThrow('Account is deactivated');

    jest.mocked(userRepo.findUserWithPasswordByEmail).mockResolvedValueOnce({
      ...baseUser,
      passwordHash,
    });
    jest.mocked(userRepo.updateLastLogin).mockResolvedValueOnce();
    const res = await loginUserService({ email: 'dev@loglens.dev', password: 'Password123!' });
    expect(res.user.email).toBe(baseUser.email);
    expect(typeof res.token).toBe('string');
    expect(emailService.enqueueWelcomeEmail).not.toHaveBeenCalled();
  });

  it('enforces 72 UTF-8 byte limit on login without leaking account existence', async () => {
    const exact72Bytes = 'p'.repeat(72);
    const hash72 = await bcrypt.hash(exact72Bytes, 4);

    jest.mocked(userRepo.findUserWithPasswordByEmail).mockResolvedValueOnce({
      ...baseUser,
      passwordHash: hash72,
    });
    jest.mocked(userRepo.updateLastLogin).mockResolvedValueOnce();

    const okRes = await loginUserService({ email: 'dev@loglens.dev', password: exact72Bytes });
    expect(okRes.user.email).toBe(baseUser.email);

    // Same 72-byte prefix with an extra suffix must be rejected with generic 401 before DB lookup.
    await expect(
      loginUserService({ email: 'dev@loglens.dev', password: `${exact72Bytes}x` }),
    ).rejects.toThrow('Invalid email or password');
    expect(userRepo.findUserWithPasswordByEmail).toHaveBeenCalledTimes(1);

    // Multibyte Unicode exceeding 72 UTF-8 bytes must also be rejected with generic 401.
    await expect(
      loginUserService({ email: 'dev@loglens.dev', password: '😀'.repeat(25) }),
    ).rejects.toThrow('Invalid email or password');
    expect(userRepo.findUserWithPasswordByEmail).toHaveBeenCalledTimes(1);
  });

  it('getMeService returns profile or throws for missing/deactivated user', async () => {
    jest.mocked(userRepo.findUserById).mockResolvedValueOnce(null);
    await expect(getMeService('missing')).rejects.toThrow('User not found');

    jest.mocked(userRepo.findUserById).mockResolvedValueOnce({ ...baseUser, isActive: false });
    await expect(getMeService(baseUser._id.toString())).rejects.toThrow('Account is deactivated');

    jest.mocked(userRepo.findUserById).mockResolvedValueOnce(baseUser);
    const profile = await getMeService(baseUser._id.toString());
    expect(profile.email).toBe(baseUser.email);
  });

  it('forgotPasswordService rejects missing or inactive accounts, sends OTP for active accounts, and invalidates OTP on email failure', async () => {
    jest.mocked(userRepo.findUserByEmail).mockResolvedValueOnce(null);
    await expect(forgotPasswordService({ email: 'missing@loglens.dev' })).rejects.toThrow(
      'No account exists for this email',
    );
    expect(emailService.sendPasswordResetOtpEmail).not.toHaveBeenCalled();

    jest.mocked(userRepo.findUserByEmail).mockResolvedValueOnce({ ...baseUser, isActive: false });
    await expect(forgotPasswordService({ email: baseUser.email })).rejects.toThrow(
      'Account is deactivated',
    );
    expect(emailService.sendPasswordResetOtpEmail).not.toHaveBeenCalled();

    jest.mocked(userRepo.findUserByEmail).mockResolvedValueOnce(baseUser);
    jest.spyOn(otpUtils, 'generateOtpCode').mockReturnValue('482910');
    jest.mocked(otpRepo.invalidateOtpsForEmail).mockResolvedValue();
    jest.mocked(otpRepo.createOtp).mockResolvedValue({
      _id: new Types.ObjectId(),
      email: baseUser.email,
      otpHash: 'hash',
      purpose: OtpPurpose.PASSWORD_RESET,
      expiresAt: new Date(Date.now() + 600_000),
      attempts: 0,
      verifiedAt: null,
      resetTokenHash: null,
      resetTokenExpiresAt: null,
      usedAt: null,
      createdAt: now,
    });
    jest.mocked(emailService.sendPasswordResetOtpEmail).mockResolvedValueOnce();

    const okRes = await forgotPasswordService({ email: 'Dev@LogLens.dev' });
    expect(okRes.message).toBe('Verification code sent to your email.');
    expect(emailService.sendPasswordResetOtpEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: baseUser.email,
        toName: baseUser.name,
        otp: '482910',
      }),
    );

    jest.mocked(userRepo.findUserByEmail).mockResolvedValueOnce(baseUser);
    jest
      .mocked(emailService.sendPasswordResetOtpEmail)
      .mockRejectedValueOnce(new AppError(502, 'Delivery failed'));
    await expect(forgotPasswordService({ email: baseUser.email })).rejects.toThrow(
      'Delivery failed',
    );
    expect(otpRepo.invalidateOtpsForEmail).toHaveBeenCalledTimes(3);
  });

  it('verifyOtpService validates expiry, max attempts, mismatch, and success', async () => {
    jest.mocked(otpRepo.findLatestActiveOtp).mockResolvedValueOnce(null);
    await expect(verifyOtpService({ email: baseUser.email, otp: '123456' })).rejects.toThrow(
      'Invalid or expired verification code',
    );

    const expiredRecord: otpRepo.OtpRecord = {
      _id: new Types.ObjectId(),
      email: baseUser.email,
      otpHash: otpUtils.hashOtpCode(baseUser.email, '123456', process.env.JWT_SECRET!),
      purpose: OtpPurpose.PASSWORD_RESET,
      expiresAt: new Date(Date.now() - 1000),
      attempts: 0,
      verifiedAt: null,
      resetTokenHash: null,
      resetTokenExpiresAt: null,
      usedAt: null,
      createdAt: now,
    };
    jest.mocked(otpRepo.findLatestActiveOtp).mockResolvedValueOnce(expiredRecord);
    await expect(verifyOtpService({ email: baseUser.email, otp: '123456' })).rejects.toThrow(
      'Invalid or expired verification code',
    );

    jest.mocked(otpRepo.findLatestActiveOtp).mockResolvedValueOnce({
      ...expiredRecord,
      expiresAt: new Date(Date.now() + 600_000),
      attempts: 5,
    });
    await expect(verifyOtpService({ email: baseUser.email, otp: '123456' })).rejects.toThrow(
      'Too many verification attempts',
    );

    jest.mocked(otpRepo.findLatestActiveOtp).mockResolvedValueOnce({
      ...expiredRecord,
      expiresAt: new Date(Date.now() + 600_000),
      attempts: 0,
    });
    jest.mocked(otpRepo.incrementOtpAttempts).mockResolvedValueOnce();
    await expect(verifyOtpService({ email: baseUser.email, otp: '999999' })).rejects.toThrow(
      'Invalid or expired verification code',
    );
    expect(otpRepo.incrementOtpAttempts).toHaveBeenCalledWith(expiredRecord._id.toString());

    jest.mocked(otpRepo.findLatestActiveOtp).mockResolvedValueOnce({
      ...expiredRecord,
      expiresAt: new Date(Date.now() + 600_000),
      attempts: 0,
    });
    const fakeToken = 'a'.repeat(64);
    jest.spyOn(otpUtils, 'generateResetToken').mockReturnValueOnce(fakeToken);
    jest.mocked(otpRepo.storeVerifiedResetToken).mockResolvedValueOnce();

    const verified = await verifyOtpService({ email: baseUser.email, otp: '123456' });
    expect(verified).toEqual({ message: 'Verification code verified', resetToken: fakeToken });
    expect(otpRepo.storeVerifiedResetToken).toHaveBeenCalledWith(
      expiredRecord._id.toString(),
      otpUtils.hashResetToken(fakeToken, process.env.JWT_SECRET!),
      expect.any(Date),
    );
  });

  it('resetPasswordService enforces reset token verification, expiry, replay/concurrency protection, and active user', async () => {
    const token = 'b'.repeat(64);
    const tokenHash = otpUtils.hashResetToken(token, process.env.JWT_SECRET!);
    const claimedRecord: otpRepo.OtpRecord = {
      _id: new Types.ObjectId(),
      email: baseUser.email,
      otpHash: otpUtils.hashOtpCode(baseUser.email, '123456', process.env.JWT_SECRET!),
      purpose: OtpPurpose.PASSWORD_RESET,
      expiresAt: new Date(Date.now() + 600_000),
      attempts: 0,
      verifiedAt: now,
      resetTokenHash: null,
      resetTokenExpiresAt: null,
      usedAt: now,
      createdAt: now,
    };

    await expect(resetPasswordService({ resetToken: token, newPassword: 'short' })).rejects.toThrow(
      'Password must be at least 8 characters long',
    );

    jest.mocked(otpRepo.consumeResetTokenAtomically).mockResolvedValueOnce(null);
    await expect(
      resetPasswordService({ resetToken: token, newPassword: 'NewPassword123!' }),
    ).rejects.toThrow('Invalid or expired reset token');
    expect(otpRepo.consumeResetTokenAtomically).toHaveBeenCalledWith(
      tokenHash,
      OtpPurpose.PASSWORD_RESET,
      expect.any(Date),
    );

    jest.mocked(otpRepo.consumeResetTokenAtomically).mockResolvedValueOnce(claimedRecord);
    jest.mocked(userRepo.findUserByEmail).mockResolvedValueOnce(null);
    await expect(
      resetPasswordService({ resetToken: token, newPassword: 'NewPassword123!' }),
    ).rejects.toThrow('Invalid or expired reset token');

    jest.mocked(otpRepo.consumeResetTokenAtomically).mockResolvedValueOnce(claimedRecord);
    jest.mocked(userRepo.findUserByEmail).mockResolvedValueOnce({ ...baseUser, isActive: false });
    await expect(
      resetPasswordService({ resetToken: token, newPassword: 'NewPassword123!' }),
    ).rejects.toThrow('Account is deactivated');

    // Simulate concurrent reset calls with the same token: only the first atomic claim succeeds.
    jest
      .mocked(otpRepo.consumeResetTokenAtomically)
      .mockResolvedValueOnce(claimedRecord)
      .mockResolvedValueOnce(null);
    jest.mocked(userRepo.findUserByEmail).mockResolvedValueOnce(baseUser);
    jest.mocked(userRepo.updateUserPassword).mockResolvedValueOnce();

    const [firstResult, secondResult] = await Promise.allSettled([
      resetPasswordService({ resetToken: token, newPassword: 'NewPassword123!' }),
      resetPasswordService({ resetToken: token, newPassword: 'NewPassword123!' }),
    ]);

    expect(firstResult).toEqual({
      status: 'fulfilled',
      value: { message: 'Password updated successfully' },
    });
    expect(secondResult.status).toBe('rejected');
    expect(userRepo.updateUserPassword).toHaveBeenCalledTimes(1);
    expect(userRepo.updateUserPassword).toHaveBeenCalledWith(
      baseUser._id.toString(),
      expect.any(String),
    );
  });

  it('checkEmailAvailabilityService returns success for available email and throws 409 for existing email', async () => {
    jest.mocked(userRepo.findUserByEmail).mockResolvedValueOnce(null);
    const available = await checkEmailAvailabilityService({ email: 'New@LogLens.dev' });
    expect(available).toEqual({ message: 'Email is available' });
    expect(userRepo.findUserByEmail).toHaveBeenCalledWith('new@loglens.dev');

    jest.mocked(userRepo.findUserByEmail).mockResolvedValueOnce(baseUser);
    await expect(checkEmailAvailabilityService({ email: baseUser.email })).rejects.toThrow(
      'An account with this email already exists. Please try Sign in.',
    );
  });

  it('refreshTokenService rotates tokens, detects token reuse, and checks active user', async () => {
    const incomingToken = 'r'.repeat(64);
    const sessionRecord: refreshSessionRepo.RefreshSessionRecord = {
      _id: new Types.ObjectId(),
      userId: baseUser._id.toString(),
      tokenHash: 'hash',
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      replacedByTokenHash: null,
      createdAt: now,
    };

    jest
      .mocked(refreshSessionRepo.consumeRefreshSessionAtomically)
      .mockResolvedValueOnce(sessionRecord);
    jest.mocked(userRepo.findUserById).mockResolvedValueOnce(baseUser);
    jest.mocked(refreshSessionRepo.createRefreshSession).mockResolvedValueOnce(sessionRecord);

    const rotated = await refreshTokenService({ refreshToken: incomingToken });
    expect(typeof rotated.token).toBe('string');
    expect(typeof rotated.refreshToken).toBe('string');
    expect(rotated.user.id).toBe(baseUser._id.toString());

    // Reuse detection: token already revoked -> revokes all user sessions
    jest.mocked(refreshSessionRepo.consumeRefreshSessionAtomically).mockResolvedValueOnce(null);
    jest
      .mocked(refreshSessionRepo.findRefreshSessionByHash)
      .mockResolvedValueOnce({ ...sessionRecord, revokedAt: now });
    await expect(refreshTokenService({ refreshToken: incomingToken })).rejects.toThrow(
      'Invalid or expired refresh token',
    );
    expect(refreshSessionRepo.revokeAllRefreshSessionsForUser).toHaveBeenCalledWith(
      baseUser._id.toString(),
      expect.any(Date),
    );

    // Unknown or expired token (not revoked) -> throws 401 without revoking all
    jest.mocked(refreshSessionRepo.consumeRefreshSessionAtomically).mockResolvedValueOnce(null);
    jest.mocked(refreshSessionRepo.findRefreshSessionByHash).mockResolvedValueOnce(null);
    await expect(refreshTokenService({ refreshToken: incomingToken })).rejects.toThrow(
      'Invalid or expired refresh token',
    );

    // Missing user -> 401
    jest
      .mocked(refreshSessionRepo.consumeRefreshSessionAtomically)
      .mockResolvedValueOnce(sessionRecord);
    jest.mocked(userRepo.findUserById).mockResolvedValueOnce(null);
    await expect(refreshTokenService({ refreshToken: incomingToken })).rejects.toThrow(
      'Invalid or expired refresh token',
    );

    // Deactivated user -> revokes all sessions and throws 403
    jest
      .mocked(refreshSessionRepo.consumeRefreshSessionAtomically)
      .mockResolvedValueOnce(sessionRecord);
    jest.mocked(userRepo.findUserById).mockResolvedValueOnce({ ...baseUser, isActive: false });
    await expect(refreshTokenService({ refreshToken: incomingToken })).rejects.toThrow(
      'Account is deactivated',
    );
  });

  it('logoutUserService revokes refresh session when token is provided', async () => {
    const res1 = await logoutUserService(baseUser._id.toString(), {
      refreshToken: 'refresh-123',
    });
    expect(res1).toEqual({ message: 'Logged out successfully' });
    expect(refreshSessionRepo.revokeRefreshSessionByHash).toHaveBeenCalledWith(
      expect.any(String),
      baseUser._id.toString(),
    );

    const res2 = await logoutUserService(baseUser._id.toString());
    expect(res2).toEqual({ message: 'Logged out successfully' });
  });

  it('sendSignupOtpService checks duplicates, enforces cooldown, handles email errors, and verifySignupOtpService issues token', async () => {
    jest.mocked(userRepo.findUserByEmail).mockResolvedValueOnce(baseUser);
    await expect(
      sendSignupOtpService({ name: 'Dev User', email: 'dev@loglens.dev' }),
    ).rejects.toThrow('An account with this email already exists');

    jest.mocked(userRepo.findUserByEmail).mockResolvedValueOnce(null);
    jest.mocked(otpRepo.findLatestActiveOtp).mockResolvedValueOnce({
      _id: new Types.ObjectId(),
      email: 'new@loglens.dev',
      otpHash: 'h',
      purpose: OtpPurpose.SIGNUP_VERIFICATION,
      expiresAt: new Date(Date.now() + 60_000),
      attempts: 0,
      verifiedAt: null,
      resetTokenHash: null,
      resetTokenExpiresAt: null,
      usedAt: null,
      createdAt: new Date(),
    });
    await expect(
      sendSignupOtpService({ name: 'New User', email: 'new@loglens.dev' }),
    ).rejects.toMatchObject({ statusCode: 429 });

    jest.mocked(userRepo.findUserByEmail).mockResolvedValueOnce(null);
    jest.mocked(otpRepo.findLatestActiveOtp).mockResolvedValueOnce(null);
    jest.spyOn(otpUtils, 'generateOtpCode').mockReturnValueOnce('654321');
    jest.mocked(emailService.sendSignupOtpEmail).mockRejectedValueOnce(new Error('SMTP down'));
    await expect(
      sendSignupOtpService({ name: 'New User', email: 'new@loglens.dev' }),
    ).rejects.toThrow('SMTP down');
    expect(otpRepo.invalidateOtpsForEmail).toHaveBeenCalledWith(
      'new@loglens.dev',
      OtpPurpose.SIGNUP_VERIFICATION,
    );

    jest.mocked(userRepo.findUserByEmail).mockResolvedValueOnce(null);
    jest.mocked(otpRepo.findLatestActiveOtp).mockResolvedValueOnce({
      _id: new Types.ObjectId(),
      email: 'new@loglens.dev',
      otpHash: 'h',
      purpose: OtpPurpose.SIGNUP_VERIFICATION,
      expiresAt: new Date(Date.now() + 60_000),
      attempts: 0,
      verifiedAt: null,
      resetTokenHash: null,
      resetTokenExpiresAt: null,
      usedAt: null,
      createdAt: new Date(Date.now() - 60_000),
    });
    jest.spyOn(otpUtils, 'generateOtpCode').mockReturnValueOnce('654321');
    jest.mocked(emailService.sendSignupOtpEmail).mockResolvedValueOnce();
    const sent = await sendSignupOtpService({ name: 'New User', email: 'new@loglens.dev' });
    expect(sent.message).toBe('Verification code sent to your email.');

    // Zero cooldown branch
    const origCooldown = env.otp.resendCooldownSeconds;
    env.otp.resendCooldownSeconds = 0;
    jest.mocked(userRepo.findUserByEmail).mockResolvedValueOnce(null);
    jest.spyOn(otpUtils, 'generateOtpCode').mockReturnValueOnce('654321');
    jest.mocked(emailService.sendSignupOtpEmail).mockResolvedValueOnce();
    await sendSignupOtpService({ name: 'New User', email: 'new@loglens.dev' });
    env.otp.resendCooldownSeconds = origCooldown;

    // verifySignupOtpService
    jest.mocked(otpRepo.findLatestActiveOtp).mockResolvedValueOnce({
      _id: new Types.ObjectId(),
      email: 'new@loglens.dev',
      otpHash: 'h',
      purpose: OtpPurpose.SIGNUP_VERIFICATION,
      expiresAt: new Date(Date.now() + 60_000),
      attempts: 0,
      verifiedAt: null,
      resetTokenHash: null,
      resetTokenExpiresAt: null,
      usedAt: null,
      createdAt: new Date(),
    });
    jest.spyOn(otpUtils, 'verifyOtpHash').mockReturnValueOnce(true);
    jest.spyOn(otpUtils, 'generateResetToken').mockReturnValueOnce('signup-token');
    const verified = await verifySignupOtpService({ email: 'new@loglens.dev', otp: '654321' });
    expect(verified).toEqual({
      message: 'Email verified successfully',
      verificationToken: 'signup-token',
    });
  });
});
