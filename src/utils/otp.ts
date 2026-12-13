import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

const OTP_MIN = 100_000;
const OTP_MAX = 1_000_000;
const RESET_TOKEN_BYTES = 32;

export const generateOtpCode = (): string => randomInt(OTP_MIN, OTP_MAX).toString();

export const hashOtpCode = (email: string, otp: string, secret: string): string => {
  const normalizedEmail = email.toLowerCase().trim();
  return createHmac('sha256', secret).update(`${normalizedEmail}:${otp.trim()}`).digest('hex');
};

export const verifyOtpHash = (
  email: string,
  otp: string,
  expectedHash: string,
  secret: string,
): boolean => {
  const candidate = hashOtpCode(email, otp, secret);
  const candidateBuf = Buffer.from(candidate, 'hex');
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (candidateBuf.length !== expectedBuf.length) {
    return false;
  }
  return timingSafeEqual(candidateBuf, expectedBuf);
};

export const generateResetToken = (): string => randomBytes(RESET_TOKEN_BYTES).toString('hex');

export const hashResetToken = (token: string, secret: string): string =>
  createHmac('sha256', secret).update(token.trim()).digest('hex');
