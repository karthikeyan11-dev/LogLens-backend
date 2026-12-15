import { ProcessingStatus } from '../../constants/log';
import { escapeHtml, renderEmailLayout } from './emailLayout.template';

export type LogProcessedEmailParams = {
  readonly name: string;
  readonly filename: string;
  readonly status: ProcessingStatus;
  readonly parsedEntryCount: number;
  readonly malformedLineCount: number;
  readonly errorMessage?: string | null;
};

export const logProcessedEmailTemplate = ({
  name,
  filename,
  status,
  parsedEntryCount,
  malformedLineCount,
  errorMessage,
}: LogProcessedEmailParams): string => {
  const safeName = escapeHtml(name);
  const safeFilename = escapeHtml(filename);
  const isFailed = status === ProcessingStatus.FAILED;
  const heading = isFailed ? 'Log Processing Failed' : 'Log Processing Complete';
  const statusColor = isFailed ? '#dc2626' : '#ea580c';

  const detailsHtml = isFailed
    ? `<p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#dc2626;">
  Reason: ${escapeHtml(errorMessage ?? 'Unexpected processing error')}
</p>`
    : `<table width="100%" cellpadding="0" cellspacing="0" style="background-color:#09090b;border-radius:8px;padding:16px 20px;margin:0 0 18px;">
  <tr>
    <td style="font-size:13px;color:#a1a1aa;">Parsed Entries</td>
    <td align="right" style="font-size:15px;font-weight:700;color:#ea580c;">${parsedEntryCount}</td>
  </tr>
  <tr>
    <td style="font-size:13px;color:#a1a1aa;padding-top:8px;">Malformed Lines</td>
    <td align="right" style="font-size:15px;font-weight:700;color:#f4f4f5;padding-top:8px;">${malformedLineCount}</td>
  </tr>
</table>`;

  const bodyHtml = `<h1 style="margin:0 0 12px;font-size:20px;font-weight:700;color:#09090b;">${heading}</h1>
<p style="margin:0 0 18px;font-size:15px;line-height:1.6;color:#52525b;">
  Hi <strong style="color:#09090b;">${safeName}</strong>,<br />
  Processing finished for <strong style="color:#09090b;">${safeFilename}</strong> with status
  <strong style="color:${statusColor};">${escapeHtml(status)}</strong>.
</p>
${detailsHtml}
<p style="margin:0;font-size:13px;line-height:1.6;color:#71717a;">
  Sign in to LogLens to inspect the parsed log entries and diagnostics.
</p>`;

  return renderEmailLayout({
    title: `${heading} — LogLens`,
    bodyHtml,
  });
};
