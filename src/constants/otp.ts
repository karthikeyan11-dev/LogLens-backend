export const OtpPurpose = {
  PASSWORD_RESET: 'PASSWORD_RESET',
} as const;

export type OtpPurpose = (typeof OtpPurpose)[keyof typeof OtpPurpose];
