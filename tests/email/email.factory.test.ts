import { createEmailProvider } from '../../src/email/email.factory';
import * as brevoProvider from '../../src/email/providers/brevo.provider';
import * as consoleProvider from '../../src/email/providers/console.provider';

describe('email factory', () => {
  it('selects Brevo or console provider based on config', () => {
    const fakeBrevo = { send: jest.fn() };
    const fakeConsole = { send: jest.fn() };
    jest.spyOn(brevoProvider, 'createBrevoEmailProvider').mockReturnValueOnce(fakeBrevo);
    jest.spyOn(consoleProvider, 'createConsoleEmailProvider').mockReturnValueOnce(fakeConsole);

    const brevo = createEmailProvider({
      provider: 'brevo',
      fromName: 'LogLens',
      fromAddress: 'noreply@loglens.dev',
      brevoApiKey: 'key-123',
    });
    expect(brevo).toBe(fakeBrevo);

    const consoleImpl = createEmailProvider({
      provider: 'console',
      fromName: 'LogLens',
      fromAddress: 'noreply@loglens.dev',
      brevoApiKey: '',
    });
    expect(consoleImpl).toBe(fakeConsole);
  });
});
