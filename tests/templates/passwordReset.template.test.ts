import { passwordResetEmailTemplate } from '../../src/templates/email/passwordReset.template';

describe('passwordResetEmailTemplate', () => {
  it('renders LogLens-themed HTML and escapes user-supplied name', () => {
    const html = passwordResetEmailTemplate({
      name: '<script>alert("xss")</script>',
      otp: '482910',
      expiryMinutes: 10,
    });

    expect(html).toContain('LogLens');
    expect(html).toContain('#09090b');
    expect(html).toContain('#ea580c');
    expect(html).toContain('482910');
    expect(html).toContain('10 minutes');
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
  });
});
