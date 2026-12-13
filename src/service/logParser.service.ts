import { LogSeverity, ProcessingStatus } from '../constants/log';
import { computeErrorFingerprint, normalizeLogMessage } from '../utils/logNormalization';

export type ParsedLogEntryInput = {
  lineNumber: number;
  endLineNumber: number;
  timestamp: Date | null;
  severity: LogSeverity | null;
  rawSeverity: string | null;
  message: string;
  rawContent: string;
  logger: string | null;
  thread: string | null;
  normalizedMessage: string | null;
  fingerprint: string | null;
  isMalformed: boolean;
  parseErrorReason: string | null;
};

export type SeverityCountsMap = {
  error: number;
  warn: number;
  info: number;
  debug: number;
  trace: number;
  fatal: number;
  unknown: number;
};

export type ParsedLogResult = {
  entries: ParsedLogEntryInput[];
  totalLineCount: number;
  parsedEntryCount: number;
  malformedLineCount: number;
  severityCounts: SeverityCountsMap;
  earliestTimestamp: Date | null;
  latestTimestamp: Date | null;
  processingStatus: ProcessingStatus;
};

const SEVERITY_ALIAS_MAP: Record<string, LogSeverity> = {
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

const PINO_LEVEL_MAP: Record<number, LogSeverity> = {
  10: LogSeverity.TRACE,
  20: LogSeverity.DEBUG,
  30: LogSeverity.INFO,
  40: LogSeverity.WARN,
  50: LogSeverity.ERROR,
  60: LogSeverity.FATAL,
};

const FINGERPRINT_SEVERITIES = new Set<LogSeverity>([
  LogSeverity.ERROR,
  LogSeverity.FATAL,
  LogSeverity.WARN,
]);

const ISO_LINE_REGEX =
  /^\[?(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?)\]?\s+(?:\[?(FATAL|CRITICAL|CRIT|ERROR|ERR|WARN|WARNING|INFO|DEBUG|TRACE)\]?)?(?:\s*\[([^\]]+)\])?(?:\s*\(([^)]+)\))?\s*(?:[:-]\s*)?(.*)$/i;

const SYSLOG_LINE_REGEX =
  /^([A-Z][a-z]{2}\s+\d{1,2}\s+\d{2}:\d{2}:\d{2})\s+(?:\S+\s+)?(?:\[?(FATAL|CRITICAL|CRIT|ERROR|ERR|WARN|WARNING|INFO|DEBUG|TRACE)\]?[:\s-]+)?(.*)$/;

const SEVERITY_FIRST_REGEX =
  /^\[?(FATAL|CRITICAL|CRIT|ERROR|ERR|WARN|WARNING|INFO|DEBUG|TRACE)\]?(?:\s*\[([^\]]+)\])?(?:\s*\(([^)]+)\))?\s*(?:[:-]\s+|\s+)(.+)$/i;

const CONTINUATION_REGEX =
  /^(?:\s+\S|Caused by:|Traceback \(most recent call last\):|\.\.\.\s+\d+\s+more|---\s+End of inner exception)/;

const mapSeverityToken = (rawToken: string | undefined): LogSeverity => {
  if (!rawToken) {
    return LogSeverity.UNKNOWN;
  }
  return SEVERITY_ALIAS_MAP[rawToken.toUpperCase()] ?? LogSeverity.UNKNOWN;
};

const parseTimestampValue = (raw: unknown): Date | null => {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const date = new Date(raw);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  if (typeof raw === 'string' && raw.trim().length > 0) {
    const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(raw)
      ? raw.replace(' ', 'T')
      : raw;
    const date = new Date(normalized);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return null;
};

const buildFingerprintFields = (
  severity: LogSeverity,
  message: string,
): { normalizedMessage: string | null; fingerprint: string | null } => {
  if (!FINGERPRINT_SEVERITIES.has(severity) || message.trim().length === 0) {
    return { normalizedMessage: null, fingerprint: null };
  }
  const normalizedMessage = normalizeLogMessage(message);
  return {
    normalizedMessage,
    fingerprint: computeErrorFingerprint(severity, normalizedMessage),
  };
};

const tryParseJsonLine = (
  trimmedLine: string,
  rawLine: string,
  lineNumber: number,
): ParsedLogEntryInput | null => {
  if (!trimmedLine.startsWith('{')) {
    return null;
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmedLine);
  } catch {
    return {
      lineNumber,
      endLineNumber: lineNumber,
      timestamp: null,
      severity: LogSeverity.UNKNOWN,
      rawSeverity: null,
      message: trimmedLine,
      rawContent: rawLine,
      logger: null,
      thread: null,
      normalizedMessage: null,
      fingerprint: null,
      isMalformed: true,
      parseErrorReason: 'Invalid JSON log line',
    };
  }

  const record = parsed as Record<string, unknown>;
  const rawMsg = record.message ?? record.msg;
  if (typeof rawMsg !== 'string' || rawMsg.trim().length === 0) {
    return {
      lineNumber,
      endLineNumber: lineNumber,
      timestamp: parseTimestampValue(record.timestamp ?? record.time ?? record['@timestamp']),
      severity: LogSeverity.UNKNOWN,
      rawSeverity: null,
      message: trimmedLine,
      rawContent: rawLine,
      logger: null,
      thread: null,
      normalizedMessage: null,
      fingerprint: null,
      isMalformed: true,
      parseErrorReason: 'JSON log entry is missing a message field',
    };
  }

  const rawLevel = record.level ?? record.severity ?? record.lvl;
  let severity: LogSeverity = LogSeverity.UNKNOWN;
  let rawSeverity: string | null = null;
  if (typeof rawLevel === 'string') {
    rawSeverity = rawLevel;
    severity = mapSeverityToken(rawLevel);
  } else if (typeof rawLevel === 'number') {
    rawSeverity = String(rawLevel);
    severity = PINO_LEVEL_MAP[rawLevel] ?? LogSeverity.UNKNOWN;
  }

  const message = rawMsg.trim();
  const { normalizedMessage, fingerprint } = buildFingerprintFields(severity, message);

  return {
    lineNumber,
    endLineNumber: lineNumber,
    timestamp: parseTimestampValue(
      record.timestamp ?? record.time ?? record.ts ?? record['@timestamp'],
    ),
    severity,
    rawSeverity,
    message,
    rawContent: rawLine,
    logger:
      typeof record.logger === 'string'
        ? record.logger
        : typeof record.service === 'string'
          ? record.service
          : null,
    thread: typeof record.thread === 'string' ? record.thread : null,
    normalizedMessage,
    fingerprint,
    isMalformed: false,
    parseErrorReason: null,
  };
};

const tryParseTextLine = (
  trimmedLine: string,
  rawLine: string,
  lineNumber: number,
): ParsedLogEntryInput | null => {
  const isoMatch = ISO_LINE_REGEX.exec(trimmedLine);
  if (isoMatch) {
    const [, rawTs, rawSev, rawLogger, rawThread, rawMsg] = isoMatch;
    const timestamp = parseTimestampValue(rawTs);
    const severity = mapSeverityToken(rawSev);
    const message = String(rawMsg).trim();
    if (timestamp && (rawSev !== undefined || message.length > 0)) {
      const { normalizedMessage, fingerprint } = buildFingerprintFields(severity, message);
      return {
        lineNumber,
        endLineNumber: lineNumber,
        timestamp,
        severity,
        rawSeverity: rawSev ?? null,
        message,
        rawContent: rawLine,
        logger: rawLogger?.trim() ?? null,
        thread: rawThread?.trim() ?? null,
        normalizedMessage,
        fingerprint,
        isMalformed: false,
        parseErrorReason: null,
      };
    }
  }

  const sevFirstMatch = SEVERITY_FIRST_REGEX.exec(trimmedLine);
  if (sevFirstMatch) {
    const [, rawSev, rawLogger, rawThread, rawMsg] = sevFirstMatch;
    const severity = mapSeverityToken(rawSev);
    const message = String(rawMsg).trim();
    const { normalizedMessage, fingerprint } = buildFingerprintFields(severity, message);
    return {
      lineNumber,
      endLineNumber: lineNumber,
      timestamp: null,
      severity,
      rawSeverity: String(rawSev),
      message,
      rawContent: rawLine,
      logger: rawLogger?.trim() ?? null,
      thread: rawThread?.trim() ?? null,
      normalizedMessage,
      fingerprint,
      isMalformed: false,
      parseErrorReason: null,
    };
  }

  const syslogMatch = SYSLOG_LINE_REGEX.exec(trimmedLine);
  if (syslogMatch) {
    const [, rawTs, rawSev, rawMsg] = syslogMatch;
    const currentYear = new Date().getUTCFullYear();
    const timestamp = parseTimestampValue(`${currentYear} ${rawTs}`);
    const severity = mapSeverityToken(rawSev);
    const message = String(rawMsg).trim();
    if (timestamp && message.length > 0) {
      const { normalizedMessage, fingerprint } = buildFingerprintFields(severity, message);
      return {
        lineNumber,
        endLineNumber: lineNumber,
        timestamp,
        severity,
        rawSeverity: rawSev ?? null,
        message,
        rawContent: rawLine,
        logger: null,
        thread: null,
        normalizedMessage,
        fingerprint,
        isMalformed: false,
        parseErrorReason: null,
      };
    }
  }

  return null;
};

const incrementSeverityCount = (counts: SeverityCountsMap, severity: LogSeverity | null): void => {
  switch (severity) {
    case LogSeverity.ERROR:
      counts.error += 1;
      break;
    case LogSeverity.WARN:
      counts.warn += 1;
      break;
    case LogSeverity.INFO:
      counts.info += 1;
      break;
    case LogSeverity.DEBUG:
      counts.debug += 1;
      break;
    case LogSeverity.TRACE:
      counts.trace += 1;
      break;
    case LogSeverity.FATAL:
      counts.fatal += 1;
      break;
    default:
      counts.unknown += 1;
      break;
  }
};

export const parseLogContent = (rawText: string): ParsedLogResult => {
  const lines = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const entries: ParsedLogEntryInput[] = [];
  const severityCounts: SeverityCountsMap = {
    error: 0,
    warn: 0,
    info: 0,
    debug: 0,
    trace: 0,
    fatal: 0,
    unknown: 0,
  };

  let parsedEntryCount = 0;
  let malformedLineCount = 0;
  let earliestTimestamp: Date | null = null;
  let latestTimestamp: Date | null = null;
  let activeEntry: ParsedLogEntryInput | null = null;

  for (const [index, rawLine] of lines.entries()) {
    const lineNumber = index + 1;
    const trimmed = rawLine.trim();

    if (trimmed.length === 0) {
      continue;
    }

    const jsonEntry = tryParseJsonLine(trimmed, rawLine, lineNumber);
    if (jsonEntry) {
      entries.push(jsonEntry);
      if (jsonEntry.isMalformed) {
        malformedLineCount += 1;
        activeEntry = null;
      } else {
        parsedEntryCount += 1;
        activeEntry = jsonEntry;
      }
      incrementSeverityCount(severityCounts, jsonEntry.severity);
      if (jsonEntry.timestamp) {
        if (!earliestTimestamp || jsonEntry.timestamp < earliestTimestamp) {
          earliestTimestamp = jsonEntry.timestamp;
        }
        if (!latestTimestamp || jsonEntry.timestamp > latestTimestamp) {
          latestTimestamp = jsonEntry.timestamp;
        }
      }
      continue;
    }

    if (activeEntry && !activeEntry.isMalformed && CONTINUATION_REGEX.test(rawLine)) {
      const candidateNewEntry = tryParseTextLine(trimmed, rawLine, lineNumber);
      if (!candidateNewEntry) {
        activeEntry.endLineNumber = lineNumber;
        activeEntry.rawContent = `${activeEntry.rawContent}\n${rawLine}`;
        continue;
      }
    }

    const textEntry = tryParseTextLine(trimmed, rawLine, lineNumber);
    if (textEntry) {
      entries.push(textEntry);
      parsedEntryCount += 1;
      activeEntry = textEntry;
      incrementSeverityCount(severityCounts, textEntry.severity);
      if (textEntry.timestamp) {
        if (!earliestTimestamp || textEntry.timestamp < earliestTimestamp) {
          earliestTimestamp = textEntry.timestamp;
        }
        if (!latestTimestamp || textEntry.timestamp > latestTimestamp) {
          latestTimestamp = textEntry.timestamp;
        }
      }
      continue;
    }

    const malformedEntry: ParsedLogEntryInput = {
      lineNumber,
      endLineNumber: lineNumber,
      timestamp: null,
      severity: LogSeverity.UNKNOWN,
      rawSeverity: null,
      message: trimmed,
      rawContent: rawLine,
      logger: null,
      thread: null,
      normalizedMessage: null,
      fingerprint: null,
      isMalformed: true,
      parseErrorReason: 'Unrecognized log line format',
    };
    entries.push(malformedEntry);
    malformedLineCount += 1;
    incrementSeverityCount(severityCounts, LogSeverity.UNKNOWN);
    activeEntry = null;
  }

  const processingStatus =
    malformedLineCount > 0 ? ProcessingStatus.COMPLETED_WITH_ERRORS : ProcessingStatus.COMPLETED;

  return {
    entries,
    totalLineCount: lines.length,
    parsedEntryCount,
    malformedLineCount,
    severityCounts,
    earliestTimestamp,
    latestTimestamp,
    processingStatus,
  };
};
