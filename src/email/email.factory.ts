import type { AppEnv } from '../config/env';
import type { EmailProvider } from '../types/email';
import { createBrevoEmailProvider } from './providers/brevo.provider';
import { createConsoleEmailProvider } from './providers/console.provider';

export const createEmailProvider = (emailConfig: AppEnv['email']): EmailProvider => {
  if (emailConfig.provider === 'brevo') {
    return createBrevoEmailProvider({
      apiKey: emailConfig.brevoApiKey,
      fromName: emailConfig.fromName,
      fromAddress: emailConfig.fromAddress,
    });
  }

  return createConsoleEmailProvider();
};
