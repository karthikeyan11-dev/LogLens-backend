export const OtpPurpose = {
  PASSWORD_RESET: 'PASSWORD_RESET',
  SIGNUP_VERIFICATION: 'SIGNUP_VERIFICATION',
} as const;

export type OtpPurpose = (typeof OtpPurpose)[keyof typeof OtpPurpose];
