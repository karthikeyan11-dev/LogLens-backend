import { escapeHtml, renderEmailLayout } from '../../src/templates/email/emailLayout.template';

describe('emailLayout.template', () => {
  it('escapes HTML special characters', () => {
    expect(escapeHtml(`<script>alert("x" & 'y')</script>`)).toBe(
      '&lt;script&gt;alert(&quot;x&quot; &amp; &#39;y&#39;)&lt;/script&gt;',
    );
  });

  it('renders shared LogLens header, body slot, and footer with default and custom subtitle', () => {
    const defaultHtml = renderEmailLayout({
      title: 'Test <Email>',
      bodyHtml: '<p>Hello</p>',
    });

    expect(defaultHtml).toContain('<title>Test &lt;Email&gt;</title>');
    expect(defaultHtml).toContain('LogLens');
    expect(defaultHtml).toContain('Structured engineering diagnostics');
    expect(defaultHtml).toContain('<p>Hello</p>');
    expect(defaultHtml).toContain('© 2026 LogLens. All rights reserved.');

    const customHtml = renderEmailLayout({
      title: 'Custom',
      subtitle: 'Security Alert',
      bodyHtml: '<p>Body</p>',
    });
    expect(customHtml).toContain('Security Alert');
  });
});
