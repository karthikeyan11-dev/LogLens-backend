import {
  buildCsvDownloadFilename,
  sanitizeCsvCell,
  serializeCsvRows,
} from '../../src/utils/csvExport';

describe('csvExport', () => {
  it('sanitizes null, primitive, date, object, quoted, and formula-injection cells', () => {
    expect(sanitizeCsvCell(null)).toBe('');
    expect(sanitizeCsvCell(undefined)).toBe('');
    expect(sanitizeCsvCell(42)).toBe('42');
    expect(sanitizeCsvCell(true)).toBe('true');
    expect(sanitizeCsvCell(new Date('2026-12-14T10:00:00.000Z'))).toBe('2026-12-14T10:00:00.000Z');
    expect(sanitizeCsvCell({ code: 500 })).toBe('"{""code"":500}"');

    expect(sanitizeCsvCell('=CMD()')).toBe("'=CMD()");
    expect(sanitizeCsvCell('+1+2')).toBe("'+1+2");
    expect(sanitizeCsvCell('-10')).toBe("'-10");
    expect(sanitizeCsvCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(sanitizeCsvCell('\t=1+1')).toBe("'\t=1+1");
    expect(sanitizeCsvCell('  =1+1')).toBe("'  =1+1");

    expect(sanitizeCsvCell('hello, "world"')).toBe('"hello, ""world"""');
    expect(sanitizeCsvCell('line1\nline2')).toBe('"line1\nline2"');
    expect(sanitizeCsvCell(' padded ')).toBe('" padded "');
  });

  it('serializes rows with CRLF and builds safe CSV download filenames', () => {
    const csv = serializeCsvRows([
      ['Field', 'Value'],
      ['Formula', '=1+1'],
    ]);
    expect(csv).toBe("Field,Value\r\nFormula,'=1+1\r\n");

    expect(buildCsvDownloadFilename('prod-api.log')).toBe('prod-api-investigation-report.csv');
    expect(buildCsvDownloadFilename('my log file (1).txt')).toBe(
      'my-log-file-1-investigation-report.csv',
    );
    expect(buildCsvDownloadFilename('...log')).toBe('log-file-investigation-report.csv');
  });
});
