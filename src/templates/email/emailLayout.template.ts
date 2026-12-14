export type EmailLayoutParams = {
  readonly title: string;
  readonly bodyHtml: string;
  readonly subtitle?: string;
};

export const escapeHtml = (value: string): string =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

export const renderEmailLayout = ({
  title,
  bodyHtml,
  subtitle = 'Structured engineering diagnostics',
}: EmailLayoutParams): string => {
  const safeTitle = escapeHtml(title);
  const safeSubtitle = escapeHtml(subtitle);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${safeTitle}</title>
</head>
<body style="margin:0;padding:0;background-color:#f4f4f5;font-family:ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f4f4f5;padding:40px 16px;">
    <tr>
      <td align="center">
        <table width="560" cellpadding="0" cellspacing="0" style="max-width:560px;width:100%;">
          <tr>
            <td style="background-color:#09090b;border-radius:12px 12px 0 0;padding:32px 36px;text-align:left;">
              <div style="font-size:24px;font-weight:700;color:#ea580c;letter-spacing:-0.02em;">LogLens</div>
              <div style="font-size:13px;color:#fb923c;margin-top:6px;">${safeSubtitle}</div>
            </td>
          </tr>
          <tr>
            <td style="background-color:#ffffff;padding:36px;border-left:1px solid #e4e4e7;border-right:1px solid #e4e4e7;">
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td style="background-color:#fafafa;border:1px solid #e4e4e7;border-top:none;border-radius:0 0 12px 12px;padding:20px 36px;text-align:center;">
              <p style="margin:0;font-size:12px;color:#71717a;">© 2026 LogLens. All rights reserved.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
};
