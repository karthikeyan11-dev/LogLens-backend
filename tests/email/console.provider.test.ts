import { env } from '../../src/config/env';
import { createConsoleEmailProvider } from '../../src/email/providers/console.provider';
import { logger } from '../../src/utils/logger';

describe('console email provider', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('logs metadata without logging email HTML or OTP secrets in non-development environments', async () => {
    const infoSpy = jest.spyOn(logger, 'info').mockImplementation(() => undefined);
    const provider = createConsoleEmailProvider();

    await provider.send({
      to: 'dev@loglens.dev',
      toName: 'Dev User',
      subject: 'Reset code',
      html: '<p>SECRET_OTP_999999</p>',
    });

    expect(infoSpy).toHaveBeenCalledTimes(1);
    expect(infoSpy).toHaveBeenCalledWith(
      { to: 'dev@loglens.dev', subject: 'Reset code' },
      'Email dispatched via console provider',
    );
  });

  it('prints extracted 6-digit OTP in development mode when present in HTML', async () => {
    const originalNodeEnv = env.nodeEnv;
    Object.assign(env, { nodeEnv: 'development' });
    const infoSpy = jest.spyOn(logger, 'info').mockImplementation(() => undefined);
    const provider = createConsoleEmailProvider();

    await provider.send({
      to: 'dev@loglens.dev',
      toName: 'Dev User',
      subject: 'Verification code',
      html: '<span>123456</span>',
    });

    expect(infoSpy).toHaveBeenCalledWith(
      { to: 'dev@loglens.dev', otp: '123456' },
      'Development console OTP code',
    );

    await provider.send({
      to: 'dev@loglens.dev',
      toName: 'Dev User',
      subject: 'Welcome',
      html: '<p>Welcome to LogLens</p>',
    });
    expect(infoSpy).toHaveBeenCalledTimes(3);

    Object.assign(env, { nodeEnv: originalNodeEnv });
  });
});
