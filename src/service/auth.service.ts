import bcrypt from 'bcrypt';
import jwt, { type SignOptions } from 'jsonwebtoken';

import { env } from '../config/env';
import { OtpPurpose } from '../constants/otp';
import { UserRole } from '../constants/roles';
import type {
  AuthResponseDto,
  CheckEmailRequestDto,
  ForgotPasswordRequestDto,
  LoginRequestDto,
  LogoutRequestDto,
  RefreshTokenRequestDto,
  RegisterRequestDto,
  ResetPasswordRequestDto,
  SendSignupOtpRequestDto,
  UserProfileDto,
  VerifyOtpRequestDto,
  VerifyOtpResponseDto,
  VerifySignupOtpResponseDto,
} from '../dto/auth/auth.dto';
import type { MessageResponseDto } from '../dto/common/common.dto';
import {
  consumeResetTokenAtomically,
  createOtp,
  findLatestActiveOtp,
  incrementOtpAttempts,
  invalidateOtpsForEmail,
  type OtpRecord,
  storeVerifiedResetToken,
} from '../repo/otp.repo';
import {
  consumeRefreshSessionAtomically,
  createRefreshSession,
  findRefreshSessionByHash,
  revokeAllRefreshSessionsForUser,
  revokeRefreshSessionByHash,
} from '../repo/refreshSession.repo';
import {
  createUser,
  findUserByEmail,
  findUserById,
  findUserWithPasswordByEmail,
  type SafeUserRecord,
  updateLastLogin,
  updateUserPassword,
} from '../repo/user.repo';
import { toUserProfileDto } from '../transformer/user.transformer';
import { AppError } from '../utils/AppError';
import { logger } from '../utils/logger';
import {
  generateOtpCode,
  generateResetToken,
  hashOtpCode,
  hashResetToken,
  verifyOtpHash,
} from '../utils/otp';
import {
  enqueueWelcomeEmail,
  sendPasswordResetOtpEmail,
  sendSignupOtpEmail,
} from './email.service';

export type JwtTokenPayload = {
  sub: string;
  email: string;
  role: UserRole;
};

const BCRYPT_SALT_ROUNDS = 12;
const BCRYPT_MAX_PASSWORD_BYTES = 72;
const MIN_PASSWORD_LENGTH = 8;
const MIN_NAME_LENGTH = 2;
const MAX_NAME_LENGTH = 120;
const MS_PER_SECOND = 1000;
const MS_PER_MINUTE = 60_000;
const MS_PER_DAY = 24 * 60 * 60 * 1000;
const FORGOT_PASSWORD_SENT_MESSAGE = 'Verification code sent to your email.';
const SIGNUP_OTP_SENT_MESSAGE = 'Verification code sent to your email.';

const issueAuthSession = async (user: SafeUserRecord): Promise<AuthResponseDto> => {
  const token = signAuthToken({
    sub: user._id.toString(),
    email: user.email,
    role: user.role,
  });
  const refreshToken = generateResetToken();
  const tokenHash = hashResetToken(refreshToken, env.jwtSecret);
  const expiresAt = new Date(Date.now() + env.jwtRefreshExpiresDays * MS_PER_DAY);

  await createRefreshSession({
    userId: user._id.toString(),
    tokenHash,
    expiresAt,
  });

  return {
    token,
    refreshToken,
    user: toUserProfileDto(user),
  };
};

const normalizeAndValidateName = (rawName: string): string => {
  const normalized = rawName.trim();
  if (normalized.length === 0) {
    throw AppError.badRequest('Name cannot be empty or whitespace-only');
  }
  if (normalized.length < MIN_NAME_LENGTH || normalized.length > MAX_NAME_LENGTH) {
    throw AppError.badRequest(
      `Name must be between ${MIN_NAME_LENGTH} and ${MAX_NAME_LENGTH} characters`,
    );
  }
  return normalized;
};

const validatePassword = (password: string): void => {
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw AppError.badRequest(`Password must be at least ${MIN_PASSWORD_LENGTH} characters long`);
  }
  // Bcrypt silently truncates inputs beyond 72 UTF-8 bytes; reject oversized passwords explicitly.
  if (Buffer.byteLength(password, 'utf8') > BCRYPT_MAX_PASSWORD_BYTES) {
    throw AppError.badRequest(`Password must not exceed ${BCRYPT_MAX_PASSWORD_BYTES} UTF-8 bytes`);
  }
};

const assertOtpResendCooldown = async (email: string, purpose: OtpPurpose): Promise<void> => {
  const cooldownMs = env.otp.resendCooldownSeconds * MS_PER_SECOND;
  if (cooldownMs <= 0) {
    return;
  }

  const latestOtp = await findLatestActiveOtp(email, purpose);
  if (!latestOtp) {
    return;
  }

  const elapsedMs = Date.now() - latestOtp.createdAt.getTime();
  if (elapsedMs < cooldownMs) {
    const retryAfterSeconds = Math.max(1, Math.ceil((cooldownMs - elapsedMs) / MS_PER_SECOND));
    throw AppError.tooManyRequests(
      `Please wait ${retryAfterSeconds} seconds before requesting a new verification code`,
    );
  }
};

const validateActiveOtpAttempt = async (
  email: string,
  otp: string,
  purpose: OtpPurpose,
): Promise<OtpRecord> => {
  const otpRecord = await findLatestActiveOtp(email, purpose);
  if (!otpRecord || otpRecord.expiresAt.getTime() <= Date.now()) {
    throw AppError.unauthorized('Invalid or expired verification code');
  }

  if (otpRecord.attempts >= env.otp.maxAttempts) {
    throw AppError.tooManyRequests('Too many verification attempts. Please request a new code.');
  }

  const isMatch = verifyOtpHash(email, otp, otpRecord.otpHash, env.jwtSecret);
  if (!isMatch) {
    await incrementOtpAttempts(otpRecord._id.toString());
    throw AppError.unauthorized('Invalid or expired verification code');
  }

  return otpRecord;
};

export const signAuthToken = (payload: JwtTokenPayload): string => {
  const options: SignOptions = {
    expiresIn: env.jwtExpiresIn as NonNullable<SignOptions['expiresIn']>,
  };
  return jwt.sign(payload, env.jwtSecret, options);
};

export const verifyAuthToken = (token: string): JwtTokenPayload => {
  try {
    const decoded = jwt.verify(token, env.jwtSecret) as jwt.JwtPayload;
    const rawRole: unknown = decoded.role;
    if (
      typeof decoded.sub !== 'string' ||
      typeof decoded.email !== 'string' ||
      (rawRole !== UserRole.USER && rawRole !== UserRole.SUPER_ADMIN)
    ) {
      throw AppError.unauthorized('Invalid authentication token');
    }
    return {
      sub: decoded.sub,
      email: decoded.email,
      role: rawRole,
    };
  } catch (err: unknown) {
    if (err instanceof AppError) throw err;
    throw AppError.unauthorized('Invalid or expired authentication token');
  }
};

export const checkEmailAvailabilityService = async (
  input: CheckEmailRequestDto,
): Promise<MessageResponseDto> => {
  const normalizedEmail = input.email.toLowerCase().trim();
  const existingUser = await findUserByEmail(normalizedEmail);
  if (existingUser) {
    throw AppError.conflict('An account with this email already exists. Please try Sign in.');
  }
  return { message: 'Email is available' };
};

export const sendSignupOtpService = async (
  input: SendSignupOtpRequestDto,
): Promise<MessageResponseDto> => {
  const normalizedEmail = input.email.toLowerCase().trim();
  const normalizedName = normalizeAndValidateName(input.name);

  const existing = await findUserByEmail(normalizedEmail);
  if (existing) {
    throw AppError.conflict('An account with this email already exists. Please try Sign in.');
  }

  await assertOtpResendCooldown(normalizedEmail, OtpPurpose.SIGNUP_VERIFICATION);
  await invalidateOtpsForEmail(normalizedEmail, OtpPurpose.SIGNUP_VERIFICATION);

  const otp = generateOtpCode();
  const otpHash = hashOtpCode(normalizedEmail, otp, env.jwtSecret);
  const expiresAt = new Date(Date.now() + env.otp.expiresMinutes * MS_PER_MINUTE);

  await createOtp({
    email: normalizedEmail,
    otpHash,
    purpose: OtpPurpose.SIGNUP_VERIFICATION,
    expiresAt,
  });

  try {
    await sendSignupOtpEmail({
      to: normalizedEmail,
      toName: normalizedName,
      otp,
      expiresMinutes: env.otp.expiresMinutes,
    });
  } catch (err: unknown) {
    await invalidateOtpsForEmail(normalizedEmail, OtpPurpose.SIGNUP_VERIFICATION);
    logger.error({ email: normalizedEmail, err }, 'Signup verification OTP email dispatch failed');
    throw err;
  }

  return { message: SIGNUP_OTP_SENT_MESSAGE };
};

export const verifySignupOtpService = async (
  input: VerifyOtpRequestDto,
): Promise<VerifySignupOtpResponseDto> => {
  const normalizedEmail = input.email.toLowerCase().trim();
  const otpRecord = await validateActiveOtpAttempt(
    normalizedEmail,
    input.otp,
    OtpPurpose.SIGNUP_VERIFICATION,
  );
  const verificationToken = generateResetToken();
  const verificationTokenHash = hashResetToken(verificationToken, env.jwtSecret);
  const tokenExpiresAt = new Date(Date.now() + env.otp.expiresMinutes * MS_PER_MINUTE);

  await storeVerifiedResetToken(otpRecord._id.toString(), verificationTokenHash, tokenExpiresAt);
  return { message: 'Email verified successfully', verificationToken };
};

export const registerUserService = async (input: RegisterRequestDto): Promise<AuthResponseDto> => {
  const normalizedEmail = input.email.toLowerCase().trim();
  const normalizedName = normalizeAndValidateName(input.name);
  validatePassword(input.password);

  const existing = await findUserByEmail(normalizedEmail);
  if (existing) {
    throw AppError.conflict('Email is already registered');
  }

  const verificationTokenHash = hashResetToken(input.verificationToken, env.jwtSecret);
  const consumed = await consumeResetTokenAtomically(
    verificationTokenHash,
    OtpPurpose.SIGNUP_VERIFICATION,
    new Date(),
    normalizedEmail,
  );
  if (!consumed) {
    throw AppError.unauthorized('Invalid or expired email verification token');
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_SALT_ROUNDS);
  // Public registration always creates a normal USER; SUPER_ADMIN cannot be self-assigned.
  const user = await createUser({
    email: normalizedEmail,
    name: normalizedName,
    passwordHash,
    role: UserRole.USER,
  });

  await enqueueWelcomeEmail({ to: user.email, toName: user.name });

  return issueAuthSession(user);
};

export const loginUserService = async (input: LoginRequestDto): Promise<AuthResponseDto> => {
  // Reject passwords exceeding bcrypt's 72-byte limit with the same generic 401
  // to avoid leaking account existence or validation details.
  if (Buffer.byteLength(input.password, 'utf8') > BCRYPT_MAX_PASSWORD_BYTES) {
    throw AppError.unauthorized('Invalid email or password');
  }

  const user = await findUserWithPasswordByEmail(input.email);
  if (!user) {
    throw AppError.unauthorized('Invalid email or password');
  }

  const passwordMatches = await bcrypt.compare(input.password, user.passwordHash);
  if (!passwordMatches) {
    throw AppError.unauthorized('Invalid email or password');
  }

  if (!user.isActive) {
    throw AppError.forbidden('Account is deactivated');
  }

  await updateLastLogin(user._id.toString());

  return issueAuthSession(user);
};

export const refreshTokenService = async (
  input: RefreshTokenRequestDto,
): Promise<AuthResponseDto> => {
  const now = new Date();
  const incomingHash = hashResetToken(input.refreshToken, env.jwtSecret);
  const nextRefreshToken = generateResetToken();
  const nextTokenHash = hashResetToken(nextRefreshToken, env.jwtSecret);

  const consumed = await consumeRefreshSessionAtomically(incomingHash, nextTokenHash, now);
  if (!consumed) {
    const existing = await findRefreshSessionByHash(incomingHash);
    if (existing?.revokedAt) {
      await revokeAllRefreshSessionsForUser(existing.userId, now);
      logger.warn({ userId: existing.userId }, 'Refresh token reuse detected; sessions revoked');
    }
    throw AppError.unauthorized('Invalid or expired refresh token');
  }

  const user = await findUserById(consumed.userId);
  if (!user) {
    throw AppError.unauthorized('Invalid or expired refresh token');
  }
  if (!user.isActive) {
    await revokeAllRefreshSessionsForUser(user._id.toString(), now);
    throw AppError.forbidden('Account is deactivated');
  }

  const token = signAuthToken({
    sub: user._id.toString(),
    email: user.email,
    role: user.role,
  });
  const expiresAt = new Date(now.getTime() + env.jwtRefreshExpiresDays * MS_PER_DAY);
  await createRefreshSession({
    userId: user._id.toString(),
    tokenHash: nextTokenHash,
    expiresAt,
  });

  return {
    token,
    refreshToken: nextRefreshToken,
    user: toUserProfileDto(user),
  };
};

export const logoutUserService = async (
  userId: string,
  input?: LogoutRequestDto,
): Promise<MessageResponseDto> => {
  if (input?.refreshToken) {
    const tokenHash = hashResetToken(input.refreshToken, env.jwtSecret);
    await revokeRefreshSessionByHash(tokenHash, userId);
  }
  return { message: 'Logged out successfully' };
};

export const getMeService = async (userId: string): Promise<UserProfileDto> => {
  const user = await findUserById(userId);
  if (!user) {
    throw AppError.unauthorized('User not found');
  }
  if (!user.isActive) {
    throw AppError.forbidden('Account is deactivated');
  }
  return toUserProfileDto(user);
};

export const forgotPasswordService = async (
  input: ForgotPasswordRequestDto,
): Promise<MessageResponseDto> => {
  const normalizedEmail = input.email.toLowerCase().trim();
  const user = await findUserByEmail(normalizedEmail);

  if (!user) {
    throw AppError.notFound('No account exists for this email');
  }

  if (!user.isActive) {
    throw AppError.forbidden('Account is deactivated');
  }

  await assertOtpResendCooldown(normalizedEmail, OtpPurpose.PASSWORD_RESET);
  await invalidateOtpsForEmail(normalizedEmail, OtpPurpose.PASSWORD_RESET);

  const otp = generateOtpCode();
  const otpHash = hashOtpCode(normalizedEmail, otp, env.jwtSecret);
  const expiresAt = new Date(Date.now() + env.otp.expiresMinutes * MS_PER_MINUTE);

  await createOtp({
    email: normalizedEmail,
    otpHash,
    purpose: OtpPurpose.PASSWORD_RESET,
    expiresAt,
  });

  try {
    await sendPasswordResetOtpEmail({
      to: user.email,
      toName: user.name,
      otp,
      expiresMinutes: env.otp.expiresMinutes,
    });
  } catch (err: unknown) {
    // Invalidate the stored OTP if delivery fails so no orphaned code remains.
    await invalidateOtpsForEmail(normalizedEmail, OtpPurpose.PASSWORD_RESET);
    logger.error({ email: normalizedEmail, err }, 'Password reset OTP email dispatch failed');
    throw err;
  }

  return { message: FORGOT_PASSWORD_SENT_MESSAGE };
};

export const verifyOtpService = async (
  input: VerifyOtpRequestDto,
): Promise<VerifyOtpResponseDto> => {
  const normalizedEmail = input.email.toLowerCase().trim();
  const otpRecord = await validateActiveOtpAttempt(
    normalizedEmail,
    input.otp,
    OtpPurpose.PASSWORD_RESET,
  );
  const resetToken = generateResetToken();
  const resetTokenHash = hashResetToken(resetToken, env.jwtSecret);
  const resetTokenExpiresAt = new Date(Date.now() + env.otp.expiresMinutes * MS_PER_MINUTE);

  await storeVerifiedResetToken(otpRecord._id.toString(), resetTokenHash, resetTokenExpiresAt);
  return { message: 'Verification code verified', resetToken };
};

export const resetPasswordService = async (
  input: ResetPasswordRequestDto,
): Promise<MessageResponseDto> => {
  validatePassword(input.newPassword);

  const resetTokenHash = hashResetToken(input.resetToken, env.jwtSecret);
  const consumed = await consumeResetTokenAtomically(
    resetTokenHash,
    OtpPurpose.PASSWORD_RESET,
    new Date(),
  );
  if (!consumed) {
    throw AppError.unauthorized('Invalid or expired reset token');
  }

  const user = await findUserByEmail(consumed.email);
  if (!user) {
    throw AppError.unauthorized('Invalid or expired reset token');
  }
  if (!user.isActive) {
    throw AppError.forbidden('Account is deactivated');
  }

  const passwordHash = await bcrypt.hash(input.newPassword, BCRYPT_SALT_ROUNDS);
  await updateUserPassword(user._id.toString(), passwordHash);
  await revokeAllRefreshSessionsForUser(user._id.toString());

  logger.info({ userId: user._id.toString() }, 'User password reset completed');
  return { message: 'Password updated successfully' };
};
