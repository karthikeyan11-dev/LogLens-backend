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
export const LOG_ENTRY_BATCH_SIZE = 1000;
