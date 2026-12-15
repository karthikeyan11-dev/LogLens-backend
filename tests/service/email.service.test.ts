import { ProcessingStatus } from '../../src/constants/log';
import * as emailFactory from '../../src/email/email.factory';
import {
  enqueueLogProcessedEmail,
  enqueueWelcomeEmail,
  sendEmailDirect,
  sendPasswordResetOtpEmail,
  sendSignupOtpEmail,
} from '../../src/service/email.service';
import { AppError } from '../../src/utils/AppError';
import { logger } from '../../src/utils/logger';

const add = jest.fn().mockResolvedValue(undefined);

jest.mock('../../src/queue/email.queue', () => ({
  getEmailQueue: () => ({ add }),
}));

describe('email service', () => {
  it('sends direct and password reset OTP emails, wrapping OTP errors in AppError(502)', async () => {
    const send = jest.fn().mockResolvedValue(undefined);
    jest.spyOn(emailFactory, 'createEmailProvider').mockReturnValue({ send });

    await sendEmailDirect('direct@loglens.dev', 'Direct', 'Hello', '<p>Hi</p>');
    expect(send).toHaveBeenCalledWith({
      to: 'direct@loglens.dev',
      toName: 'Direct',
      subject: 'Hello',
      html: '<p>Hi</p>',
    });

    await sendPasswordResetOtpEmail({
      to: 'dev@loglens.dev',
      toName: 'Dev User',
      otp: '123456',
      expiresMinutes: 15,
    });

    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'dev@loglens.dev',
        toName: 'Dev User',
        subject: 'LogLens — Password Reset Verification Code',
      }),
    );

    send.mockRejectedValueOnce(new Error('network error'));
    await expect(
      sendPasswordResetOtpEmail({
        to: 'dev@loglens.dev',
        toName: 'Dev User',
        otp: '123456',
      }),
    ).rejects.toThrow(new AppError(502, 'Unable to send verification email at this time'));

    await sendSignupOtpEmail({
      to: 'new@loglens.dev',
      toName: 'New User',
      otp: '654321',
    });
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'new@loglens.dev',
        toName: 'New User',
        subject: 'LogLens — Email Verification Code',
      }),
    );

    await sendSignupOtpEmail({
      to: 'new2@loglens.dev',
      toName: 'New User 2',
      otp: '112233',
      expiresMinutes: 12,
    });
  });

  it('enqueues welcome and log-processed emails and logs enqueue failures safely', async () => {
    const errorSpy = jest.spyOn(logger, 'error').mockImplementation(() => undefined);

    await enqueueWelcomeEmail({ to: 'new@loglens.dev', toName: 'New User' });
    expect(add).toHaveBeenCalledWith(
      'send',
      expect.objectContaining({
        to: 'new@loglens.dev',
        toName: 'New User',
        subject: 'Welcome to LogLens',
      }),
    );

    await enqueueLogProcessedEmail({
      to: 'dev@loglens.dev',
      toName: 'Dev',
      filename: 'app.log',
      status: ProcessingStatus.COMPLETED,
      parsedEntryCount: 10,
      malformedLineCount: 0,
    });
    expect(add).toHaveBeenCalledWith(
      'send',
      expect.objectContaining({
        to: 'dev@loglens.dev',
        subject: 'LogLens — app.log (COMPLETED)',
      }),
    );

    add.mockRejectedValueOnce(new Error('redis unavailable'));
    await enqueueLogProcessedEmail({
      to: 'dev@loglens.dev',
      toName: 'Dev',
      filename: 'app.log',
      status: ProcessingStatus.FAILED,
      parsedEntryCount: 0,
      malformedLineCount: 0,
      errorMessage: 'boom',
    });
    expect(errorSpy).toHaveBeenCalled();
  });
});
