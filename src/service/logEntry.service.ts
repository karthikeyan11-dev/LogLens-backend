import {
  ALLOWED_LOG_ENTRIES_LIMITS,
  DEFAULT_LOG_ENTRIES_LIMIT,
  DEFAULT_LOGGERS_LIMIT,
  LogEntrySortField,
  type LogSeverity,
  MAX_LOGGERS_LIMIT,
  SortDirection,
} from '../constants/log';
import type { LogEntryListResponseDto, LoggersResponseDto } from '../dto/logs/log.dto';
import { findLogEntriesPaginated } from '../repo/logEntry.repo';
import { findDistinctLoggersForOwner, findLogFileByIdForOwner } from '../repo/logFile.repo';
import { toLogEntryDto } from '../transformer/logEntry.transformer';
import { AppError } from '../utils/AppError';

export type ListLogEntriesInput = {
  readonly cursor?: string | undefined;
  readonly limit?: number | undefined;
  readonly fileId?: string | undefined;
  readonly search?: string | undefined;
  readonly severity?: LogSeverity | undefined;
  readonly isMalformed?: boolean | undefined;
  readonly logger?: string | undefined;
  readonly fingerprint?: string | undefined;
  readonly fromDate?: string | undefined;
  readonly toDate?: string | undefined;
  readonly sortBy?: LogEntrySortField | undefined;
  readonly sortOrder?: SortDirection | undefined;
};

export type ListLogEntryLoggersInput = {
  readonly fileId?: string | undefined;
  readonly search?: string | undefined;
  readonly page?: number | undefined;
  readonly limit?: number | undefined;
};

const validateLogEntriesLimit = (limit?: number): number => {
  if (limit === undefined) {
    return DEFAULT_LOG_ENTRIES_LIMIT;
  }
  if (!ALLOWED_LOG_ENTRIES_LIMITS.has(limit)) {
    throw AppError.badRequest('Limit must be one of 20, 50, or 100');
  }
  return limit;
};

export const listAllLogEntriesService = async (
  ownerId: string,
  input: ListLogEntriesInput,
): Promise<LogEntryListResponseDto> => {
  if (input.fileId) {
    const ownedFile = await findLogFileByIdForOwner(input.fileId, ownerId);
    if (!ownedFile) {
      throw AppError.notFound('Log file not found');
    }
  }

  const page = await findLogEntriesPaginated({
    ownerId,
    logFileId: input.fileId,
    cursor: input.cursor,
    limit: validateLogEntriesLimit(input.limit),
    search: input.search,
    severity: input.severity,
    isMalformed: input.isMalformed,
    logger: input.logger,
    fingerprint: input.fingerprint,
    fromDate: input.fromDate,
    toDate: input.toDate,
    sortBy: input.sortBy ?? LogEntrySortField.TIMESTAMP,
    sortOrder: input.sortOrder ?? SortDirection.DESC,
  });

  return {
    items: page.items.map(toLogEntryDto),
    pageInfo: page.pageInfo,
  };
};

export const listLogFileEntriesService = async (
  ownerId: string,
  fileId: string,
  input: Omit<ListLogEntriesInput, 'fileId'>,
): Promise<LogEntryListResponseDto> => {
  const ownedFile = await findLogFileByIdForOwner(fileId, ownerId);
  if (!ownedFile) {
    throw AppError.notFound('Log file not found');
  }

  const page = await findLogEntriesPaginated({
    ownerId,
    logFileId: fileId,
    cursor: input.cursor,
    limit: validateLogEntriesLimit(input.limit),
    search: input.search,
    severity: input.severity,
    isMalformed: input.isMalformed,
    logger: input.logger,
    fingerprint: input.fingerprint,
    fromDate: input.fromDate,
    toDate: input.toDate,
    sortBy: input.sortBy ?? LogEntrySortField.LINE_NUMBER,
    sortOrder: input.sortOrder ?? SortDirection.ASC,
  });

  return {
    items: page.items.map(toLogEntryDto),
    pageInfo: page.pageInfo,
  };
};

export const listLogEntryLoggersService = async (
  ownerId: string,
  input: ListLogEntryLoggersInput = {},
): Promise<LoggersResponseDto> => {
  const page = Math.max(input.page ?? 1, 1);
  const limit = Math.min(Math.max(input.limit ?? DEFAULT_LOGGERS_LIMIT, 1), MAX_LOGGERS_LIMIT);

  const result = await findDistinctLoggersForOwner({
    ownerId,
    fileId: input.fileId,
    search: input.search,
    page,
    limit,
  });
  if (result === null) {
    throw AppError.notFound('Log file not found');
  }

  return {
    loggers: result.loggers,
    page,
    limit,
    total: result.total,
    hasMore: page * limit < result.total,
  };
};
