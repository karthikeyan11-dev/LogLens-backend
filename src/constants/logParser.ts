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

export const SYSLOG_MONTH_MAP: Record<string, number> = {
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

export const SEVERITY_TOKEN_GROUP = 'FATAL|CRITICAL|CRIT|ERROR|ERR|WARN|WARNING|INFO|DEBUG|TRACE';

export const ISO_TIMESTAMP_PREFIX_REGEX =
  /^\[?(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:[.,]\d+)?(?:Z|[+-]\d{2}:?\d{2})?)\]?(?:\s+(.*))?$/i;

export const SYSLOG_BASE_REGEX =
  /^([A-Z][a-z]{2})\s+(\d{1,2})\s+(\d{2}):(\d{2}):(\d{2})\s+(\S+)\s+(.*)$/;

export const SYSLOG_SEVERITY_PREFIX_REGEX = new RegExp(
  `^\\[?(${SEVERITY_TOKEN_GROUP})\\]?(?:[:\\s-]+|$)(.*)$`,
  'i',
);

export const SYSLOG_PROC_SEVERITY_REGEX = new RegExp(
  `^([A-Za-z0-9_.-]+?)(?:\\[\\d+\\])?\\s+(${SEVERITY_TOKEN_GROUP})\\b[:\\s-]*(.*)$`,
  'i',
);

export const SYSLOG_PROC_COLON_REGEX = /^([A-Za-z0-9_.-]+?)(?:\[\d+\])?:\s+(.*)$/;

export const LEADING_SEVERITY_TOKEN_REGEX = new RegExp(
  `^\\[?(${SEVERITY_TOKEN_GROUP})\\]?(?:\\s*[:-]?\\s*|\\s*$)(.*)$`,
  'i',
);

export const LEADING_BRACKET_TOKEN_REGEX = /^\[([^\]]+)\]\s*(?:[:-]\s*)?(.*)$/;

export const LEADING_PAREN_TOKEN_REGEX = /^\(([^)]+)\)\s*(?:[:-]\s*)?(.*)$/;

export const BARE_LOGGER_PREFIX_REGEX = /^([A-Za-z0-9_.-]{1,64})(?:\s*:\s+|\s+-\s+)(.+)$/;

export const CONTINUATION_REGEX =
  /^(?:\s+\S|Caused by:|Traceback \(most recent call last\):|\.\.\.\s+\d+\s+more|---\s+End of inner exception)/;

export const LOGFMT_PAIR_REGEX = /([A-Za-z_][A-Za-z0-9_.-]*)=("(?:[^"\\]|\\.)*"|\S+)/g;

export const PARSE_ERROR_REASONS = {
  invalidJson: 'Invalid JSON log line',
  missingJsonMessage: 'JSON log entry is missing a message field',
  unrecognizedFormat: 'Unrecognized log line format',
} as const;
