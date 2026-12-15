import { env } from '../../config/env';
import type { EmailMessage, EmailProvider } from '../../types/email';
import { logger } from '../../utils/logger';

const OTP_IN_HTML_PATTERN = />\s*(\d{6})\s*</;

export const createConsoleEmailProvider = (): EmailProvider => ({
  send: (message: EmailMessage): Promise<void> => {
    logger.info(
      { to: message.to, subject: message.subject },
      'Email dispatched via console provider',
    );

    if (env.nodeEnv === 'development') {
      const match = OTP_IN_HTML_PATTERN.exec(message.html);
      if (match?.[1]) {
        logger.info({ to: message.to, otp: match[1] }, 'Development console OTP code');
      }
    }

    return Promise.resolve();
  },
});
