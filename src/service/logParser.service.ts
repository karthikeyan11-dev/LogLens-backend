import { LogSeverity, ProcessingStatus } from '../constants/log';
import {
  BARE_LOGGER_PREFIX_REGEX,
  CONTINUATION_REGEX,
  FINGERPRINT_SEVERITIES,
  ISO_TIMESTAMP_PREFIX_REGEX,
  LEADING_BRACKET_TOKEN_REGEX,
  LEADING_PAREN_TOKEN_REGEX,
  LEADING_SEVERITY_TOKEN_REGEX,
  LOGFMT_PAIR_REGEX,
  PARSE_ERROR_REASONS,
  PINO_LEVEL_MAP,
  SEVERITY_ALIAS_MAP,
  SYSLOG_BASE_REGEX,
  SYSLOG_MONTH_MAP,
  SYSLOG_PROC_COLON_REGEX,
  SYSLOG_PROC_SEVERITY_REGEX,
  SYSLOG_SEVERITY_PREFIX_REGEX,
} from '../constants/logParser';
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
  loggers: string[];
  totalLineCount: number;
  parsedEntryCount: number;
  malformedLineCount: number;
  severityCounts: SeverityCountsMap;
  earliestTimestamp: Date | null;
  latestTimestamp: Date | null;
  processingStatus: ProcessingStatus;
};

type ExtractedTokens = {
  severity: LogSeverity;
  rawSeverity: string | null;
  logger: string | null;
  thread: string | null;
  message: string;
};

const normalizeOptionalText = (value: unknown): string | null => {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

const mapSeverityToken = (rawToken: string | undefined): LogSeverity => {
  if (!rawToken) {
    return LogSeverity.UNKNOWN;
  }
  return SEVERITY_ALIAS_MAP[rawToken.toUpperCase()] ?? LogSeverity.UNKNOWN;
};

const parseTimestampValue = (raw: unknown): Date | null => {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    const millis = Math.abs(raw) >= 1e9 && Math.abs(raw) < 1e12 ? raw * 1000 : raw;
    const date = new Date(millis);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  if (typeof raw === 'string' && raw.trim().length > 0) {
    const trimmed = raw.trim();
    const withDotMs = trimmed.replace(/(\d{2}:\d{2}:\d{2}),(\d+)/, '$1.$2');
    const withIsoSpace = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(withDotMs)
      ? withDotMs.replace(' ', 'T')
      : withDotMs;
    const normalized = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(withIsoSpace)
      ? `${withIsoSpace}Z`
      : withIsoSpace;
    const date = new Date(normalized);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return null;
};

const parseSyslogTimestampUtc = (
  monthName: string,
  dayStr: string,
  hourStr: string,
  minuteStr: string,
  secondStr: string,
): Date | null => {
  const month = SYSLOG_MONTH_MAP[monthName];
  if (month === undefined) {
    return null;
  }

  const day = Number(dayStr);
  const hour = Number(hourStr);
  const minute = Number(minuteStr);
  const second = Number(secondStr);

  if (day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
    return null;
  }

  const year = new Date().getUTCFullYear();
  const date = new Date(Date.UTC(year, month, day, hour, minute, second));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month || date.getUTCDate() !== day) {
    return null;
  }
  return date;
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

const extractMetaTokens = (input: string, allowBareLogger: boolean): ExtractedTokens => {
  let rest = input.trim();
  let severity: LogSeverity = LogSeverity.UNKNOWN;
  let rawSeverity: string | null = null;
  let logger: string | null = null;
  let thread: string | null = null;

  for (let i = 0; i < 4 && rest.length > 0; i += 1) {
    const sevMatch = LEADING_SEVERITY_TOKEN_REGEX.exec(rest);
    if (sevMatch && rawSeverity === null) {
      rawSeverity = String(sevMatch[1]);
      severity = mapSeverityToken(sevMatch[1]);
      rest = String(sevMatch[2]).trim();
      continue;
    }

    const bracketMatch = LEADING_BRACKET_TOKEN_REGEX.exec(rest);
    if (bracketMatch && logger === null) {
      logger = normalizeOptionalText(bracketMatch[1]);
      rest = String(bracketMatch[2]).trim();
      continue;
    }

    const parenMatch = LEADING_PAREN_TOKEN_REGEX.exec(rest);
    if (parenMatch && thread === null) {
      thread = normalizeOptionalText(parenMatch[1]);
      rest = String(parenMatch[2]).trim();
      continue;
    }

    break;
  }

  if (allowBareLogger && logger === null && rawSeverity !== null && rest.length > 0) {
    const bareMatch = BARE_LOGGER_PREFIX_REGEX.exec(rest);
    if (bareMatch) {
      logger = normalizeOptionalText(bareMatch[1]);
      rest = String(bareMatch[2]).trim();
    }
  }

  return {
    severity,
    rawSeverity,
    logger,
    thread,
    message: rest,
  };
};

const extractJsonMessage = (record: Record<string, unknown>): string | null => {
  const direct = normalizeOptionalText(record.message ?? record.msg ?? record.text);
  if (direct) {
    return direct;
  }
  if (typeof record.err === 'object' && record.err !== null) {
    return normalizeOptionalText((record.err as Record<string, unknown>).message);
  }
  return null;
};

const extractJsonLogger = (record: Record<string, unknown>): string | null =>
  normalizeOptionalText(
    record.logger ??
      record.logger_name ??
      record.loggerName ??
      record.service ??
      record.component ??
      record.module ??
      record.category ??
      record.source ??
      record.name,
  );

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
      parseErrorReason: PARSE_ERROR_REASONS.invalidJson,
    };
  }

  const record = parsed as Record<string, unknown>;
  const message = extractJsonMessage(record);
  if (!message) {
    return {
      lineNumber,
      endLineNumber: lineNumber,
      timestamp: parseTimestampValue(
        record.timestamp ?? record.time ?? record.ts ?? record['@timestamp'],
      ),
      severity: LogSeverity.UNKNOWN,
      rawSeverity: null,
      message: trimmedLine,
      rawContent: rawLine,
      logger: extractJsonLogger(record),
      thread: null,
      normalizedMessage: null,
      fingerprint: null,
      isMalformed: true,
      parseErrorReason: PARSE_ERROR_REASONS.missingJsonMessage,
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

  const { normalizedMessage, fingerprint } = buildFingerprintFields(severity, message);

  return {
    lineNumber,
    endLineNumber: lineNumber,
    timestamp: parseTimestampValue(
      record.timestamp ?? record.time ?? record.ts ?? record['@timestamp'] ?? record.datetime,
    ),
    severity,
    rawSeverity,
    message,
    rawContent: rawLine,
    logger: extractJsonLogger(record),
    thread: normalizeOptionalText(record.thread ?? record.threadName ?? record.thread_name),
    normalizedMessage,
    fingerprint,
    isMalformed: false,
    parseErrorReason: null,
  };
};

const tryParseLogfmtLine = (
  trimmedLine: string,
  rawLine: string,
  lineNumber: number,
): ParsedLogEntryInput | null => {
  if (!trimmedLine.includes('=')) {
    return null;
  }

  const pairs = new Map<string, string>();
  for (const match of trimmedLine.matchAll(LOGFMT_PAIR_REGEX)) {
    const [, key, rawVal] = match;
    if (key && rawVal !== undefined) {
      const unquoted =
        rawVal.startsWith('"') && rawVal.endsWith('"')
          ? rawVal.slice(1, -1).replace(/\\"/g, '"')
          : rawVal;
      pairs.set(key.toLowerCase(), unquoted);
    }
  }

  if (pairs.size < 2) {
    return null;
  }

  const message = normalizeOptionalText(pairs.get('msg') ?? pairs.get('message'));
  if (!message) {
    return null;
  }

  const rawLevel = pairs.get('level') ?? pairs.get('severity') ?? pairs.get('lvl');
  const severity = mapSeverityToken(rawLevel);
  const rawTs = pairs.get('ts') ?? pairs.get('time') ?? pairs.get('timestamp');
  const timestamp = parseTimestampValue(rawTs);
  const logger = normalizeOptionalText(
    pairs.get('logger') ?? pairs.get('service') ?? pairs.get('component') ?? pairs.get('module'),
  );
  const thread = normalizeOptionalText(pairs.get('thread'));
  const { normalizedMessage, fingerprint } = buildFingerprintFields(severity, message);

  return {
    lineNumber,
    endLineNumber: lineNumber,
    timestamp,
    severity,
    rawSeverity: rawLevel ?? null,
    message,
    rawContent: rawLine,
    logger,
    thread,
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
  const isoMatch = ISO_TIMESTAMP_PREFIX_REGEX.exec(trimmedLine);
  if (isoMatch) {
    const timestamp = parseTimestampValue(isoMatch[1]);
    if (timestamp) {
      const extracted = extractMetaTokens(isoMatch[2] ?? '', true);
      if (extracted.rawSeverity !== null || extracted.message.length > 0) {
        const { normalizedMessage, fingerprint } = buildFingerprintFields(
          extracted.severity,
          extracted.message,
        );
        return {
          lineNumber,
          endLineNumber: lineNumber,
          timestamp,
          severity: extracted.severity,
          rawSeverity: extracted.rawSeverity,
          message: extracted.message,
          rawContent: rawLine,
          logger: extracted.logger,
          thread: extracted.thread,
          normalizedMessage,
          fingerprint,
          isMalformed: false,
          parseErrorReason: null,
        };
      }
    }
  }

  if (LEADING_SEVERITY_TOKEN_REGEX.test(trimmedLine)) {
    const extracted = extractMetaTokens(trimmedLine, true);
    if (extracted.rawSeverity !== null && extracted.message.length > 0) {
      const { normalizedMessage, fingerprint } = buildFingerprintFields(
        extracted.severity,
        extracted.message,
      );
      return {
        lineNumber,
        endLineNumber: lineNumber,
        timestamp: null,
        severity: extracted.severity,
        rawSeverity: extracted.rawSeverity,
        message: extracted.message,
        rawContent: rawLine,
        logger: extracted.logger,
        thread: extracted.thread,
        normalizedMessage,
        fingerprint,
        isMalformed: false,
        parseErrorReason: null,
      };
    }
  }

  const syslogMatch = SYSLOG_BASE_REGEX.exec(trimmedLine);
  if (syslogMatch) {
    const [, monthName, dayStr, hourStr, minuteStr, secondStr, , restRaw] = syslogMatch;
    const timestamp = parseSyslogTimestampUtc(
      String(monthName),
      String(dayStr),
      String(hourStr),
      String(minuteStr),
      String(secondStr),
    );

    if (timestamp && restRaw) {
      const rest = restRaw.trim();
      let logger: string | null = null;
      let rawSeverity: string | null = null;
      let severity: LogSeverity = LogSeverity.UNKNOWN;
      let message = rest;

      const sevPrefixMatch = SYSLOG_SEVERITY_PREFIX_REGEX.exec(rest);
      if (sevPrefixMatch) {
        rawSeverity = String(sevPrefixMatch[1]);
        severity = mapSeverityToken(sevPrefixMatch[1]);
        message = String(sevPrefixMatch[2]).trim();
      } else {
        const procSevMatch = SYSLOG_PROC_SEVERITY_REGEX.exec(rest);
        if (procSevMatch) {
          logger = normalizeOptionalText(procSevMatch[1]);
          rawSeverity = String(procSevMatch[2]);
          severity = mapSeverityToken(procSevMatch[2]);
          message = String(procSevMatch[3]).trim();
        } else {
          const procColonMatch = SYSLOG_PROC_COLON_REGEX.exec(rest);
          if (procColonMatch) {
            logger = normalizeOptionalText(procColonMatch[1]);
            message = String(procColonMatch[2]).trim();
          }
        }
      }

      if (message.length > 0) {
        const { normalizedMessage, fingerprint } = buildFingerprintFields(severity, message);
        return {
          lineNumber,
          endLineNumber: lineNumber,
          timestamp,
          severity,
          rawSeverity,
          message,
          rawContent: rawLine,
          logger,
          thread: null,
          normalizedMessage,
          fingerprint,
          isMalformed: false,
          parseErrorReason: null,
        };
      }
    }
  }

  return tryParseLogfmtLine(trimmedLine, rawLine, lineNumber);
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
  const loggerSet = new Set<string>();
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

  const recordParsedEntry = (entry: ParsedLogEntryInput): ParsedLogEntryInput | null => {
    entries.push(entry);
    let nextActive: ParsedLogEntryInput | null = null;
    if (entry.isMalformed) {
      malformedLineCount += 1;
    } else {
      parsedEntryCount += 1;
      nextActive = entry;
      if (entry.logger) {
        loggerSet.add(entry.logger);
      }
    }
    incrementSeverityCount(severityCounts, entry.severity);
    if (entry.timestamp) {
      if (!earliestTimestamp || entry.timestamp < earliestTimestamp) {
        earliestTimestamp = entry.timestamp;
      }
      if (!latestTimestamp || entry.timestamp > latestTimestamp) {
        latestTimestamp = entry.timestamp;
      }
    }
    return nextActive;
  };

  for (const [index, rawLine] of lines.entries()) {
    const lineNumber = index + 1;
    const trimmed = rawLine.trim();

    if (trimmed.length === 0) {
      continue;
    }

    const jsonEntry = tryParseJsonLine(trimmed, rawLine, lineNumber);
    if (jsonEntry) {
      activeEntry = recordParsedEntry(jsonEntry);
      continue;
    }

    if (activeEntry && CONTINUATION_REGEX.test(rawLine)) {
      const candidateNewEntry = tryParseTextLine(trimmed, rawLine, lineNumber);
      if (!candidateNewEntry) {
        activeEntry.endLineNumber = lineNumber;
        activeEntry.rawContent = `${activeEntry.rawContent}\n${rawLine}`;
        continue;
      }
    }

    const textEntry = tryParseTextLine(trimmed, rawLine, lineNumber);
    if (textEntry) {
      activeEntry = recordParsedEntry(textEntry);
      continue;
    }

    entries.push({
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
      parseErrorReason: PARSE_ERROR_REASONS.unrecognizedFormat,
    });
    malformedLineCount += 1;
    incrementSeverityCount(severityCounts, LogSeverity.UNKNOWN);
    activeEntry = null;
  }

  const processingStatus =
    malformedLineCount > 0 ? ProcessingStatus.COMPLETED_WITH_ERRORS : ProcessingStatus.COMPLETED;

  return {
    entries,
    loggers: Array.from(loggerSet).sort((a, b) => a.localeCompare(b)),
    totalLineCount: lines.length,
    parsedEntryCount,
    malformedLineCount,
    severityCounts,
    earliestTimestamp,
    latestTimestamp,
    processingStatus,
  };
};
