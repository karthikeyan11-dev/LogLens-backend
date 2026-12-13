import { env } from '../config/env';
import type { ProcessingStatus } from '../constants/log';
import { createEmailProvider } from '../email/email.factory';
import { getEmailQueue } from '../queue/email.queue';
import { logProcessedEmailTemplate } from '../templates/email/logProcessed.template';
import { passwordResetEmailTemplate } from '../templates/email/passwordReset.template';
import { welcomeEmailTemplate } from '../templates/email/welcome.template';
import { AppError } from '../utils/AppError';
import { logger } from '../utils/logger';

export type SendPasswordResetOtpInput = {
  readonly to: string;
  readonly toName: string;
  readonly otp: string;
  readonly expiresMinutes?: number;
};

export type EnqueueWelcomeEmailInput = {
  readonly to: string;
  readonly toName: string;
};

export type EnqueueLogProcessedEmailInput = {
  readonly to: string;
  readonly toName: string;
  readonly filename: string;
  readonly status: ProcessingStatus;
  readonly parsedEntryCount: number;
  readonly malformedLineCount: number;
  readonly errorMessage?: string | null;
};

export const sendEmailDirect = async (
  to: string,
  toName: string,
  subject: string,
  html: string,
): Promise<void> => {
  const provider = createEmailProvider(env.email);
  await provider.send({ to, toName, subject, html });
};

const enqueueEmail = async (
  to: string,
  toName: string,
  subject: string,
  html: string,
): Promise<void> => {
  try {
    await getEmailQueue().add('send', { to, toName, subject, html });
  } catch (err: unknown) {
    logger.error({ to, subject, err }, 'Failed to enqueue email job');
  }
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

  try {
    await sendEmailDirect(
      input.to,
      input.toName,
      'LogLens — Password Reset Verification Code',
      html,
    );
    logger.info({ to: input.to }, 'Password reset OTP email sent');
  } catch (err: unknown) {
    logger.error({ to: input.to, err }, 'Failed to send password reset OTP email');
    throw new AppError(502, 'Unable to send verification email at this time');
  }
};

export const enqueueWelcomeEmail = async ({
  to,
  toName,
}: EnqueueWelcomeEmailInput): Promise<void> => {
  const html = welcomeEmailTemplate({ name: toName });
  await enqueueEmail(to, toName, 'Welcome to LogLens', html);
};

export const enqueueLogProcessedEmail = async (
  input: EnqueueLogProcessedEmailInput,
): Promise<void> => {
  const html = logProcessedEmailTemplate({
    name: input.toName,
    filename: input.filename,
    status: input.status,
    parsedEntryCount: input.parsedEntryCount,
    malformedLineCount: input.malformedLineCount,
    errorMessage: input.errorMessage ?? null,
  });
  await enqueueEmail(input.to, input.toName, `LogLens — ${input.filename} (${input.status})`, html);
};
