import {
  DEFAULT_LOG_ENTRIES_LIMIT,
  LogEntrySortField,
  type LogSeverity,
  MAX_CURSOR_PAGE_LIMIT,
  SortDirection,
} from '../constants/log';
import type { LogEntryListResponseDto } from '../dto/logs/log.dto';
import { findLogEntriesPaginated } from '../repo/logEntry.repo';
import { findLogFileByIdForOwner } from '../repo/logFile.repo';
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

const clampLimit = (limit?: number): number =>
  Math.min(Math.max(limit ?? DEFAULT_LOG_ENTRIES_LIMIT, 1), MAX_CURSOR_PAGE_LIMIT);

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
    limit: clampLimit(input.limit),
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
    limit: clampLimit(input.limit),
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
