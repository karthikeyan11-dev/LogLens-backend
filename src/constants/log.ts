export const ProcessingStatus = {
  PENDING: 'PENDING',
  PROCESSING: 'PROCESSING',
  COMPLETED: 'COMPLETED',
  COMPLETED_WITH_ERRORS: 'COMPLETED_WITH_ERRORS',
  FAILED: 'FAILED',
} as const;

export type ProcessingStatus = (typeof ProcessingStatus)[keyof typeof ProcessingStatus];

export const LogSeverity = {
  ERROR: 'ERROR',
  WARN: 'WARN',
  INFO: 'INFO',
  DEBUG: 'DEBUG',
  TRACE: 'TRACE',
  FATAL: 'FATAL',
  UNKNOWN: 'UNKNOWN',
} as const;

export type LogSeverity = (typeof LogSeverity)[keyof typeof LogSeverity];

export const ALLOWED_LOG_EXTENSIONS = new Set(['.log', '.txt']);
export const LOG_BINARY_SAMPLE_BYTES = 8192;

export const DEFAULT_LOG_FILES_LIMIT = 20;
export const DEFAULT_LOG_ENTRIES_LIMIT = 20;
export const ALLOWED_LOG_ENTRIES_LIMITS = new Set<number>([20, 50, 100]);
export const MAX_CURSOR_PAGE_LIMIT = 100;
export const DEFAULT_LOGGERS_LIMIT = 15;
export const MAX_LOGGERS_LIMIT = 50;
export const DEFAULT_ERROR_GROUPS_LIMIT = 10;
export const MAX_ERROR_GROUPS_LIMIT = 50;
export const TIMELINE_AUTO_HOURLY_SPAN_MS = 48 * 60 * 60 * 1000;

export const ErrorGroupSortField = {
  OCCURRENCE_COUNT: 'occurrenceCount',
  LAST_SEEN_AT: 'lastSeenAt',
  FIRST_SEEN_AT: 'firstSeenAt',
} as const;

export type ErrorGroupSortField = (typeof ErrorGroupSortField)[keyof typeof ErrorGroupSortField];

export const TimelineGranularity = {
  HOUR: 'hour',
  DAY: 'day',
} as const;

export type TimelineGranularity = (typeof TimelineGranularity)[keyof typeof TimelineGranularity];

export const LogFileSortField = {
  CREATED_AT: 'createdAt',
  ORIGINAL_FILENAME: 'originalFilename',
  FILE_SIZE_BYTES: 'fileSizeBytes',
  PARSED_ENTRY_COUNT: 'parsedEntryCount',
  PROCESSING_STATUS: 'processingStatus',
} as const;

export type LogFileSortField = (typeof LogFileSortField)[keyof typeof LogFileSortField];

export const LogEntrySortField = {
  TIMESTAMP: 'timestamp',
  LINE_NUMBER: 'lineNumber',
  SEVERITY: 'severity',
} as const;

export type LogEntrySortField = (typeof LogEntrySortField)[keyof typeof LogEntrySortField];

export const SortDirection = {
  ASC: 'asc',
  DESC: 'desc',
} as const;

export type SortDirection = (typeof SortDirection)[keyof typeof SortDirection];
