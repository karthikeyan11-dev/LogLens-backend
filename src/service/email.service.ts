import { env } from '../config/env';
import { createEmailProvider } from '../email/email.factory';
import { passwordResetEmailTemplate } from '../templates/email/passwordReset.template';
import { AppError } from '../utils/AppError';
import { logger } from '../utils/logger';

export type SendPasswordResetOtpInput = {
  readonly to: string;
  readonly toName: string;
  readonly otp: string;
  readonly expiresMinutes?: number;
};

export const sendPasswordResetOtpEmail = async (
  input: SendPasswordResetOtpInput,
): Promise<void> => {
  const expiryMinutes = input.expiresMinutes ?? env.otp.expiresMinutes;
  const html = passwordResetEmailTemplate({
    name: input.toName,
    otp: input.otp,
    expiryMinutes,
  });

  const provider = createEmailProvider(env.email);

  try {
    await provider.send({
      to: input.to,
      toName: input.toName,
      subject: 'LogLens — Password Reset Verification Code',
      html,
    });
    logger.info({ to: input.to }, 'Password reset OTP email sent');
  } catch (err: unknown) {
    logger.error({ to: input.to, err }, 'Failed to send password reset OTP email');
    throw new AppError(502, 'Unable to send verification email at this time');
  }
};
