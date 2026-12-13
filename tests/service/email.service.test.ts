import * as emailFactory from '../../src/email/email.factory';
import { sendPasswordResetOtpEmail } from '../../src/service/email.service';
import { AppError } from '../../src/utils/AppError';

describe('email service', () => {
  it('sends password reset OTP email and wraps provider errors in AppError(502)', async () => {
    const send = jest.fn().mockResolvedValueOnce(undefined);
    jest.spyOn(emailFactory, 'createEmailProvider').mockReturnValue({ send });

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
  });
});
