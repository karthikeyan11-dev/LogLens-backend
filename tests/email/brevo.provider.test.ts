import { createBrevoEmailProvider } from '../../src/email/providers/brevo.provider';

const mockSendTransacEmail = jest.fn();
const mockBrevoClient = jest.fn();

jest.mock('@getbrevo/brevo', () => ({
  get BrevoClient() {
    return mockBrevoClient;
  },
}));

describe('brevo email provider', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockBrevoClient.mockImplementation(() => ({
      transactionalEmails: {
        sendTransacEmail: mockSendTransacEmail,
      },
    }));
  });

  it('sends transactional email via BrevoClient and rethrows errors', async () => {
    mockSendTransacEmail.mockResolvedValueOnce({ messageId: 'msg-1' });
    const provider = createBrevoEmailProvider({
      apiKey: 'secret-key',
      fromName: 'LogLens',
      fromAddress: 'noreply@loglens.dev',
    });

    expect(mockBrevoClient).toHaveBeenCalledWith({ apiKey: 'secret-key' });

    await provider.send({
      to: 'dev@loglens.dev',
      toName: 'Dev User',
      subject: 'Reset code',
      html: '<p>123456</p>',
    });

    expect(mockSendTransacEmail).toHaveBeenCalledWith({
      sender: { name: 'LogLens', email: 'noreply@loglens.dev' },
      to: [{ email: 'dev@loglens.dev', name: 'Dev User' }],
      subject: 'Reset code',
      htmlContent: '<p>123456</p>',
    });

    mockSendTransacEmail.mockRejectedValueOnce(new Error('Brevo outage'));
    await expect(
      provider.send({
        to: 'dev@loglens.dev',
        toName: 'Dev User',
        subject: 'Reset code',
        html: '<p>123456</p>',
      }),
    ).rejects.toThrow('Brevo outage');
  });
});
