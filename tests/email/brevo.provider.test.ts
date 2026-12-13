import { BrevoClient } from '@getbrevo/brevo';

import { createBrevoEmailProvider } from '../../src/email/providers/brevo.provider';

const mockSendTransacEmail = jest.fn();

jest.mock('@getbrevo/brevo', () => ({
  BrevoClient: jest.fn(),
}));

describe('brevo email provider', () => {
  beforeEach(() => {
    jest.mocked(BrevoClient).mockImplementation(
      () =>
        ({
          transactionalEmails: {
            sendTransacEmail: mockSendTransacEmail,
          },
        }) as unknown as BrevoClient,
    );
  });

  it('sends transactional email via BrevoClient and rethrows errors', async () => {
    mockSendTransacEmail.mockResolvedValueOnce({ messageId: 'msg-1' });
    const provider = createBrevoEmailProvider({
      apiKey: 'secret-key',
      fromName: 'LogLens',
      fromAddress: 'noreply@loglens.dev',
    });

    expect(BrevoClient).toHaveBeenCalledWith({ apiKey: 'secret-key' });

    await provider.send({
      to: 'dev@loglens.dev',
      toName: 'Dev User',
      subject: 'Reset code',
      html: '<p>123456</p>',
    });

    expect(mockSendTransacEmail).toHaveBeenCalledWith({
      sender: { email: 'noreply@loglens.dev', name: 'LogLens' },
      to: [{ email: 'dev@loglens.dev', name: 'Dev User' }],
      subject: 'Reset code',
      htmlContent: '<p>123456</p>',
    });

    mockSendTransacEmail.mockRejectedValueOnce(new Error('Brevo API down'));
    await expect(
      provider.send({
        to: 'dev@loglens.dev',
        toName: 'Dev User',
        subject: 'Reset code',
        html: '<p>123456</p>',
      }),
    ).rejects.toThrow('Brevo API down');
  });
});
