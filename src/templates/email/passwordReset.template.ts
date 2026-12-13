import { escapeHtml, renderEmailLayout } from './emailLayout.template';

export type PasswordResetEmailParams = {
  readonly name: string;
  readonly otp: string;
  readonly expiryMinutes: number;
};

export const passwordResetEmailTemplate = ({
  name,
  otp,
  expiryMinutes,
}: PasswordResetEmailParams): string => {
  const safeName = escapeHtml(name);
  const safeOtp = escapeHtml(otp);

  const bodyHtml = `<h1 style="margin:0 0 12px;font-size:20px;font-weight:700;color:#09090b;">Reset Your Password</h1>
<p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#52525b;">
  Hi <strong style="color:#09090b;">${safeName}</strong>,<br />
  Use the verification code below to reset your LogLens password. This code expires in
  <strong style="color:#09090b;">${expiryMinutes} minutes</strong>.
</p>
<div style="background-color:#09090b;border-radius:8px;padding:20px;text-align:center;margin:0 0 24px;">
  <span style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#ea580c;">
    ${safeOtp}
  </span>
</div>
<p style="margin:0;font-size:13px;line-height:1.6;color:#71717a;">
  If you did not request a password reset, you can safely ignore this email. Your password will remain unchanged.
</p>`;

  return renderEmailLayout({
    title: 'Reset Your Password — LogLens',
    bodyHtml,
  });
};
