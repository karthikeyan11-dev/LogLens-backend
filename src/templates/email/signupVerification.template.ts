import { escapeHtml, renderEmailLayout } from './emailLayout.template';

export type SignupVerificationEmailParams = {
  readonly name: string;
  readonly otp: string;
  readonly expiryMinutes: number;
};

export const signupVerificationEmailTemplate = ({
  name,
  otp,
  expiryMinutes,
}: SignupVerificationEmailParams): string => {
  const safeName = escapeHtml(name);
  const safeOtp = escapeHtml(otp);

  const bodyHtml = `<h1 style="margin:0 0 12px;font-size:20px;font-weight:700;color:#09090b;">Verify Your Email</h1>
<p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#52525b;">
  Hi <strong style="color:#09090b;">${safeName}</strong>,<br />
  Use the verification code below to confirm your email and complete your LogLens registration. This code expires in
  <strong style="color:#09090b;">${expiryMinutes} minutes</strong>.
</p>
<div style="background-color:#09090b;border-radius:8px;padding:20px;text-align:center;margin:0 0 24px;">
  <span style="font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:8px;color:#ea580c;">
    ${safeOtp}
  </span>
</div>
<p style="margin:0;font-size:13px;line-height:1.6;color:#71717a;">
  If you did not try to create a LogLens account, you can safely ignore this email.
</p>`;

  return renderEmailLayout({
    title: 'Verify Your Email — LogLens',
    bodyHtml,
  });
};
