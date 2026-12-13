import { escapeHtml, renderEmailLayout } from './emailLayout.template';

export type WelcomeEmailParams = {
  readonly name: string;
};

export const welcomeEmailTemplate = ({ name }: WelcomeEmailParams): string => {
  const safeName = escapeHtml(name);

  const bodyHtml = `<h1 style="margin:0 0 12px;font-size:20px;font-weight:700;color:#09090b;">Welcome to LogLens</h1>
<p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#52525b;">
  Hi <strong style="color:#09090b;">${safeName}</strong>,<br />
  Your LogLens account is ready. Upload application logs to inspect structured entries, track severity trends, and group recurring errors.
</p>
<div style="background-color:#09090b;border-radius:8px;padding:16px 20px;margin:0 0 18px;">
  <span style="font-size:13px;font-weight:600;color:#ea580c;">Supported formats:</span>
  <span style="font-size:13px;color:#f4f4f5;"> .log and .txt (JSON lines, ISO-8601, syslog, and stack traces)</span>
</div>
<p style="margin:0;font-size:13px;line-height:1.6;color:#71717a;">
  If you did not create this account, please contact your administrator immediately.
</p>`;

  return renderEmailLayout({
    title: 'Welcome to LogLens',
    bodyHtml,
  });
};
