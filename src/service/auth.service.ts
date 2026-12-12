import bcrypt from 'bcrypt';
import jwt, { type SignOptions } from 'jsonwebtoken';

import { env } from '../config/env';
import { UserRole } from '../constants/roles';
import type {
  AuthResponseDto,
  LoginRequestDto,
  RegisterRequestDto,
  UserProfileDto,
} from '../dto/auth/auth.dto';
import {
  createUser,
  findUserByEmail,
  findUserById,
  findUserWithPasswordByEmail,
  updateLastLogin,
} from '../repo/user.repo';
import { toUserProfileDto } from '../transformer/user.transformer';
import { AppError } from '../utils/AppError';

const BCRYPT_SALT_ROUNDS = 12;
const BCRYPT_MAX_PASSWORD_BYTES = 72;
const MIN_PASSWORD_LENGTH = 8;
const MIN_NAME_LENGTH = 2;
const MAX_NAME_LENGTH = 120;

export type JwtTokenPayload = {
  sub: string;
  email: string;
  role: UserRole;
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

export const registerUserService = async (input: RegisterRequestDto): Promise<AuthResponseDto> => {
  const normalizedEmail = input.email.toLowerCase().trim();
  const normalizedName = normalizeAndValidateName(input.name);
  validatePassword(input.password);

  const existing = await findUserByEmail(normalizedEmail);
  if (existing) {
    throw AppError.conflict('Email is already registered');
  }

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_SALT_ROUNDS);
  // Public registration always creates a normal USER; SUPER_ADMIN cannot be self-assigned.
  const user = await createUser({
    email: normalizedEmail,
    name: normalizedName,
    passwordHash,
    role: UserRole.USER,
  });

  const token = signAuthToken({
    sub: user._id.toString(),
    email: user.email,
    role: user.role,
  });

  return {
    token,
    user: toUserProfileDto(user),
  };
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

  const token = signAuthToken({
    sub: user._id.toString(),
    email: user.email,
    role: user.role,
  });

  return {
    token,
    user: toUserProfileDto(user),
  };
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
