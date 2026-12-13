import { createConsoleEmailProvider } from '../../src/email/providers/console.provider';
import { logger } from '../../src/utils/logger';

describe('console email provider', () => {
  it('logs metadata without logging email HTML or OTP secrets', async () => {
    const infoSpy = jest.spyOn(logger, 'info').mockImplementation(() => undefined);
    const provider = createConsoleEmailProvider();

    await provider.send({
      to: 'dev@loglens.dev',
      toName: 'Dev User',
      subject: 'Reset code',
      html: '<p>SECRET_OTP_999999</p>',
    });

    expect(infoSpy).toHaveBeenCalledWith(
      { to: 'dev@loglens.dev', subject: 'Reset code' },
      'Email dispatched via console provider',
    );
  });
});
