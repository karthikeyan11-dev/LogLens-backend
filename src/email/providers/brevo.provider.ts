import { BrevoClient } from '@getbrevo/brevo';

import type { EmailMessage, EmailProvider } from '../../types/email';
import { logger } from '../../utils/logger';

export type BrevoProviderConfig = {
  readonly apiKey: string;
  readonly fromName: string;
  readonly fromAddress: string;
};

export const createBrevoEmailProvider = (config: BrevoProviderConfig): EmailProvider => {
  const client = new BrevoClient({ apiKey: config.apiKey });

  return {
    send: async (message: EmailMessage): Promise<void> => {
      try {
        await client.transactionalEmails.sendTransacEmail({
          sender: { email: config.fromAddress, name: config.fromName },
          to: [{ email: message.to, name: message.toName }],
          subject: message.subject,
          htmlContent: message.html,
        });
      } catch (err: unknown) {
        logger.error(
          { to: message.to, subject: message.subject, err },
          'Brevo email delivery failed',
        );
        throw err;
      }
    },
  };
};
