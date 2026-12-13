export const OtpPurpose = {
  PASSWORD_RESET: 'PASSWORD_RESET',
} as const;

export type OtpPurpose = (typeof OtpPurpose)[keyof typeof OtpPurpose];

export const OTP_MIN = 100_000;
export const OTP_MAX = 1_000_000;
export const RESET_TOKEN_BYTES = 32;
