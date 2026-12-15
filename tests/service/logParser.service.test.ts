import { ProcessingStatus } from '../../src/constants/log';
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
      'Xyz 99 99:99:99 app01 Invalid syslog date',
      '2026-99-99T10:00:00Z ERROR Invalid ISO date',
      '2026-12-13T10:06:00Z Unclassified timestamped event',
      'completely unrecognized raw garbage line',
      '    indented line after malformed does not attach',
      '2026-12-13T10:07:00Z INFO [App] Recovered',
      '    2026-12-13T10:08:00Z INFO [App] Indented new entry starts fresh',
    ].join('\r\n');

    const result = parseLogContent(raw);

    expect(result.processingStatus).toBe(ProcessingStatus.COMPLETED_WITH_ERRORS);
    expect(result.malformedLineCount).toBe(7);
    expect(result.parsedEntryCount).toBe(12);
    expect(result.loggers).toEqual(['api', 'App', 'billing']);
    expect(result.entries.find((e) => e.rawContent === '{bad json')?.parseErrorReason).toBe(
      'Invalid JSON log line',
    );
    expect(
      result.entries.find((e) => e.parseErrorReason === 'JSON log entry is missing a message field')
        ?.isMalformed,
    ).toBe(true);
    expect(result.entries.at(-1)?.message).toBe('Indented new entry starts fresh');
  });

  it('extracts loggers and UTC timestamps across syslog, JSON variants, ISO orders, and logfmt', () => {
    const raw = [
      'Dec 13 08:07:01 prod-api-01 nginx WARN: upstream timed out while reading response header',
      'Dec 13 08:07:02 prod-api-01 sshd[1234]: Accepted publickey for deploy',
      'Dec 31 23:59:59 prod-api-01 cron INFO: rollover check',
      'Dec 99 08:00:00 prod-api-01 Invalid day of month',
      'Feb 30 12:00:00 prod-api-01 Invalid calendar date',
      '2026-12-13 10:00:00,123 [billing] ERROR (worker-2) Payment declined',
      '2026-12-13T10:00:01Z ERROR (main) [auth-service] Token expired',
      '2026-12-13T10:00:02Z WARN cache: Evicted 10 keys',
      'ts=2026-12-13T10:00:03Z level=error logger=gateway msg="Upstream 502 error"',
      'ts=2026-12-13T10:00:04Z msg="Logfmt without level"',
      'level=warn service=worker msg="Logfmt without timestamp"',
      '2026-12-13T10:00:06Z',
      'key=only_one_pair',
      'ts=2026-12-13T10:00:04Z level=info',
      JSON.stringify({
        ts: 1765620000,
        level: 'info',
        err: { message: 'Wrapped error' },
        name: 'mailer',
      }),
      'null',
      '{"msg":"only msg"}',
      '[1,2,3]',
      '123',
      '{"level":"info","logger":"  ","msg":"Whitespace logger ignored"}',
      '2026-12-13T10:00:05Z [  ] INFO Empty bracket logger ignored',
    ].join('\n');

    const result = parseLogContent(raw);

    const nginxEntry = result.entries[0];
    expect(nginxEntry?.logger).toBe('nginx');
    expect(nginxEntry?.severity).toBe('WARN');
    expect(nginxEntry?.message).toBe('upstream timed out while reading response header');
    expect(nginxEntry?.timestamp?.toISOString().endsWith('-12-13T08:07:01.000Z')).toBe(true);

    expect(result.entries[1]?.logger).toBe('sshd');
    expect(result.entries[1]?.message).toBe('Accepted publickey for deploy');
    expect(result.entries[3]?.isMalformed).toBe(true);
    expect(result.entries[4]?.isMalformed).toBe(true);
    expect(result.entries[5]?.logger).toBe('billing');
    expect(result.entries[5]?.thread).toBe('worker-2');
    expect(result.entries[5]?.timestamp?.toISOString()).toBe('2026-12-13T10:00:00.123Z');
    expect(result.entries[6]?.logger).toBe('auth-service');
    expect(result.entries[6]?.thread).toBe('main');
    expect(result.entries[7]?.logger).toBe('cache');
    expect(result.entries[8]?.logger).toBe('gateway');
    expect(result.entries[8]?.message).toBe('Upstream 502 error');
    expect(result.entries[9]?.severity).toBe('UNKNOWN');
    expect(result.entries[10]?.logger).toBe('worker');
    expect(result.entries[11]?.isMalformed).toBe(true);
    expect(result.entries[14]?.logger).toBe('mailer');
    expect(result.entries[14]?.message).toBe('Wrapped error');
    expect(result.entries[14]?.timestamp?.getUTCFullYear()).toBe(2025);

    expect(result.loggers).toEqual([
      'auth-service',
      'billing',
      'cache',
      'cron',
      'gateway',
      'mailer',
      'nginx',
      'sshd',
      'worker',
    ]);
  });
});
