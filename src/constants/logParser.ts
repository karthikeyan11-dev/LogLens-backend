import { LogSeverity } from './log';

export const SEVERITY_ALIAS_MAP: Record<string, LogSeverity> = {
  FATAL: LogSeverity.FATAL,
  CRITICAL: LogSeverity.FATAL,
  CRIT: LogSeverity.FATAL,
  ERROR: LogSeverity.ERROR,
  ERR: LogSeverity.ERROR,
  WARN: LogSeverity.WARN,
  WARNING: LogSeverity.WARN,
  INFO: LogSeverity.INFO,
  DEBUG: LogSeverity.DEBUG,
  TRACE: LogSeverity.TRACE,
};

export const PINO_LEVEL_MAP: Record<number, LogSeverity> = {
  10: LogSeverity.TRACE,
  20: LogSeverity.DEBUG,
  30: LogSeverity.INFO,
  40: LogSeverity.WARN,
  50: LogSeverity.ERROR,
  60: LogSeverity.FATAL,
};

export const FINGERPRINT_SEVERITIES = new Set<LogSeverity>([
  LogSeverity.ERROR,
  LogSeverity.FATAL,
  LogSeverity.WARN,
]);

export const ISO_LINE_REGEX =
  /^\[?(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)\]?\s+(?:\[?(FATAL|CRITICAL|CRIT|ERROR|ERR|WARN|WARNING|INFO|DEBUG|TRACE)\]?)?(?:\s*\[([^\]]+)\])?(?:\s*\(([^)]+)\))?\s*(?:[:-]\s*)?(.*)$/i;

export const SYSLOG_LINE_REGEX =
  /^([A-Z][a-z]{2}\s+\d{1,2}\s+\d{2}:\d{2}:\d{2})\s+\S+\s+(?:(FATAL|CRITICAL|CRIT|ERROR|ERR|WARN|WARNING|INFO|DEBUG|TRACE)[:\s-]+|([A-Za-z0-9_.-]+(?:\[\d+\])?):?\s+(FATAL|CRITICAL|CRIT|ERROR|ERR|WARN|WARNING|INFO|DEBUG|TRACE)[:\s-]+|([A-Za-z0-9_.-]+(?:\[\d+\])?):\s+)?(.*)$/;

export const SYSLOG_MONTH_INDEX: Record<string, number> = {
  Jan: 0,
  Feb: 1,
  Mar: 2,
  Apr: 3,
  May: 4,
  Jun: 5,
  Jul: 6,
  Aug: 7,
  Sep: 8,
  Oct: 9,
  Nov: 10,
  Dec: 11,
};

export const SEVERITY_FIRST_REGEX =
  /^\[?(FATAL|CRITICAL|CRIT|ERROR|ERR|WARN|WARNING|INFO|DEBUG|TRACE)\]?(?:\s*\[([^\]]+)\])?(?:\s*\(([^)]+)\))?\s*(?:[:-]\s+|\s+)(.+)$/i;

export const CONTINUATION_REGEX =
  /^(?:\s+\S|Caused by:|Traceback \(most recent call last\):|\.\.\.\s+\d+\s+more|---\s+End of inner exception)/;

export const UUID_PATTERN = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
export const ISO_TIMESTAMP_PATTERN =
  /\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?\b/g;
export const IPV4_PATTERN =
  /\b(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\b/g;
export const IPV6_PATTERN = /(?<![:\w])(?:[0-9a-f]{0,4}:){2,7}[0-9a-f]{1,4}(?![:\w])/gi;
export const LONG_HEX_ID_PATTERN = /\b[0-9a-f]{16,64}\b/gi;
export const LABELED_DYNAMIC_ID_PATTERN =
  /\b(request_?id|req_?id|trace_?id|span_?id|correlation_?id|session_?id|job_?id|tx_?id|transaction_?id)\s*([=:])\s*['"]?[A-Za-z0-9._-]+['"]?/gi;
