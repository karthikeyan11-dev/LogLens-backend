import type { EmailMessage, EmailProvider } from '../../types/email';
import { logger } from '../../utils/logger';

export const createConsoleEmailProvider = (): EmailProvider => ({
  send: (message: EmailMessage): Promise<void> => {
    // Log metadata only — never log HTML body or OTP codes.
    logger.info(
      { to: message.to, subject: message.subject },
      'Email dispatched via console provider',
    );
    return Promise.resolve();
  },
});
