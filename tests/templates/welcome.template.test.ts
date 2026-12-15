import { welcomeEmailTemplate } from '../../src/templates/email/welcome.template';

describe('welcomeEmailTemplate', () => {
  it('renders LogLens-themed welcome HTML and escapes user name', () => {
    const html = welcomeEmailTemplate({ name: '<Alex & Dev>' });
    expect(html).toContain('Welcome to LogLens');
    expect(html).toContain('&lt;Alex &amp; Dev&gt;');
    expect(html).toContain('#09090b');
    expect(html).toContain('#ea580c');
  });
});
