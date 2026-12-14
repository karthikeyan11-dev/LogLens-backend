const FORMULA_INJECTION_PREFIX_REGEX = /^[\s\t\r]*[=+\-@]/;
const NEEDS_CSV_QUOTING_REGEX = /[,"\n\r]/;

export const sanitizeCsvCell = (value: unknown): string => {
  if (value === null || value === undefined) {
    return '';
  }

  let text: string;
  if (value instanceof Date) {
    text = value.toISOString();
  } else if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    text = String(value);
  } else {
    text = JSON.stringify(value);
  }

  if (FORMULA_INJECTION_PREFIX_REGEX.test(text)) {
    text = `'${text}`;
  }

  if (NEEDS_CSV_QUOTING_REGEX.test(text) || text.startsWith(' ') || text.endsWith(' ')) {
    return `"${text.replace(/"/g, '""')}"`;
  }

  return text;
};

export const serializeCsvRows = (rows: readonly (readonly unknown[])[]): string =>
  rows.map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(',')).join('\r\n') + '\r\n';

export const buildCsvDownloadFilename = (originalFilename: string): string => {
  const baseName = originalFilename.replace(/\.[^.]+$/, '');
  const safeBase =
    baseName.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[.-]+|[.-]+$/g, '') || 'log-file';
  return `${safeBase}-investigation-report.csv`;
};
