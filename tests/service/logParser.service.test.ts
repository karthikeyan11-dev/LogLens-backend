import { LogSeverity, ProcessingStatus } from '../../src/constants/log';
import { parseLogContent } from '../../src/service/logParser.service';

describe('logParser.service', () => {
  it('parses structured ISO text logs, severities, metadata, and multiline stack traces', () => {
    const raw = [
      '2026-12-13T10:00:00Z INFO [Server] (main) Server listening on port 4000',
      '2026-12-13 10:01:00.250Z WARN [Queue] High memory usage',
      '2026-12-13T10:02:00Z ERROR [AuthService] Database timeout on :5432',
      '    at connectDb (src/db.ts:12:5)',
      'Caused by: Error: ETIMEDOUT',
      '... 3 more',
      '2026-12-13T10:03:00Z FATAL [Core] Unrecoverable crash',
      '2026-12-13T10:04:00Z DEBUG [Cache] Cache hit',
      '2026-12-13T10:05:00Z TRACE [Http] Entering middleware',
      '',
      '2026-12-13T10:05:30Z ERROR',
      'ERROR [Worker] (w-1) Job failed without timestamp',
      'WARN Disk low',
    ].join('\n');

    const result = parseLogContent(raw);

    expect(result.processingStatus).toBe(ProcessingStatus.COMPLETED);
    expect(result.totalLineCount).toBe(13);
    expect(result.parsedEntryCount).toBe(9);
    expect(result.malformedLineCount).toBe(0);
    expect(result.severityCounts).toEqual({
      error: 3,
      warn: 2,
      info: 1,
      debug: 1,
      trace: 1,
      fatal: 1,
      unknown: 0,
    });
    expect(result.earliestTimestamp?.toISOString()).toBe('2026-12-13T10:00:00.000Z');
    expect(result.latestTimestamp?.toISOString()).toBe('2026-12-13T10:05:30.000Z');

    const stackEntry = result.entries[2];
    expect(stackEntry?.lineNumber).toBe(3);
    expect(stackEntry?.endLineNumber).toBe(6);
    expect(stackEntry?.rawContent).toContain('Caused by: Error: ETIMEDOUT');
    expect(stackEntry?.fingerprint).toHaveLength(64);
    expect(result.entries[0]?.fingerprint).toBeNull();
  });

  it('parses JSON lines, syslog lines, and preserves malformed lines without aborting', () => {
    const raw = [
      JSON.stringify({
        timestamp: 1765620000000,
        level: 'error',
        message: 'Payment failed',
        service: 'billing',
        thread: 'worker-1',
      }),
      JSON.stringify({
        '@timestamp': '2026-12-13T10:01:00Z',
        level: 30,
        msg: 'Pino info',
        logger: 'api',
      }),
      JSON.stringify({ time: '2026-12-13T10:02:00Z', level: 'WARN', msg: 'Low disk' }),
      JSON.stringify({ level: 99, msg: 'Unknown pino level' }),
      JSON.stringify({ level: 'CUSTOM', msg: 'Custom string level' }),
      JSON.stringify({ timestamp: 1e20, level: 'info', msg: 'Overflow numeric ts' }),
      JSON.stringify({ timestamp: 'invalid-date', msg: 'Bad ts without level' }),
      JSON.stringify({ timestamp: 'invalid-date', level: 'info' }),
      JSON.stringify({ level: 'info' }),
      '{bad json',
      'Dec 13 10:05:00 app01 WARN: Disk space at 90%',
      'Dec 13 10:05:10 app01 Daemon started',
      'Dec 13 08:07:01 prod-api-01 nginx WARN: upstream timed out (110: Connection timed out)',
      'Dec 13 08:07:02 prod-api-01 nginx[1234]: Connection reset by peer',
      'Xyz 99 99:99:99 app01 Invalid syslog date',
      'Dec 13 25:00:00 app01 Invalid syslog hour',
      'Feb 30 10:00:00 app01 Rollover syslog date',
      '2026-99-99T10:00:00Z ERROR Invalid ISO date',
      '2026-12-13T10:06:00Z Unclassified timestamped event',
      'completely unrecognized raw garbage line',
      '    indented line after malformed does not attach',
      '2026-12-13T10:07:00Z INFO [App] Recovered',
      '    2026-12-13T10:08:00Z INFO [App] Indented new entry starts fresh',
    ].join('\r\n');

    const result = parseLogContent(raw);

    expect(result.processingStatus).toBe(ProcessingStatus.COMPLETED_WITH_ERRORS);
    expect(result.malformedLineCount).toBe(9);
    expect(result.parsedEntryCount).toBe(14);
    const nginxWarn = result.entries.find((e) => e.logger === 'nginx');
    expect(nginxWarn?.severity).toBe(LogSeverity.WARN);
    expect(nginxWarn?.message).toBe('upstream timed out (110: Connection timed out)');
    const nginxPid = result.entries.find((e) => e.logger === 'nginx[1234]');
    expect(nginxPid?.severity).toBe(LogSeverity.UNKNOWN);
    expect(nginxPid?.message).toBe('Connection reset by peer');
    expect(result.entries.find((e) => e.rawContent === '{bad json')?.parseErrorReason).toBe(
      'Invalid JSON log line',
    );
    expect(
      result.entries.find((e) => e.parseErrorReason === 'JSON log entry is missing a message field')
        ?.isMalformed,
    ).toBe(true);
    expect(result.entries.at(-1)?.message).toBe('Indented new entry starts fresh');
  });

  it('parses syslog timestamps explicitly as UTC regardless of server TZ and preserves mixed min/max bounds', () => {
    const previousTz = process.env.TZ;
    const year = new Date().getUTCFullYear();
    const mixed = [
      `${year}-12-13T08:00:00.120Z INFO [Bootstrap] Started`,
      'Dec 13 08:07:01 prod-api-01 nginx WARN: upstream timed out',
      `${year}-12-13T08:09:30.000Z INFO [Shutdown] Stopped`,
    ].join('\n');

    try {
      process.env.TZ = 'Asia/Kolkata';
      const istResult = parseLogContent(mixed);
      process.env.TZ = 'America/New_York';
      const nyResult = parseLogContent(mixed);

      expect(istResult.entries[1]?.timestamp?.toISOString()).toBe(`${year}-12-13T08:07:01.000Z`);
      expect(nyResult.entries[1]?.timestamp?.toISOString()).toBe(`${year}-12-13T08:07:01.000Z`);
      expect(istResult.earliestTimestamp?.toISOString()).toBe(`${year}-12-13T08:00:00.120Z`);
      expect(istResult.latestTimestamp?.toISOString()).toBe(`${year}-12-13T08:09:30.000Z`);
    } finally {
      if (previousTz === undefined) {
        delete process.env.TZ;
      } else {
        process.env.TZ = previousTz;
      }
    }
  });
});
