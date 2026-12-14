import { Types } from 'mongoose';

import { LogEntrySortField, type LogSeverity, SortDirection } from '../constants/log';
import { LogEntryModel } from '../model/logEntry.model';
import type { ParsedLogEntryInput } from '../service/logParser.service';
import {
  buildCursorCondition,
  buildDateRangeFilter,
  type CursorPageResult,
  decodeCursor,
  encodeCursor,
} from '../utils/pagination';

export type LogEntryRecord = {
  _id: Types.ObjectId;
  logFileId: Types.ObjectId;
  ownerId: Types.ObjectId;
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
  createdAt: Date;
};

export type FindLogEntriesQuery = {
  readonly ownerId: string;
  readonly logFileId?: string | undefined;
  readonly cursor?: string | undefined;
  readonly limit: number;
  readonly search?: string | undefined;
  readonly severity?: LogSeverity | undefined;
  readonly isMalformed?: boolean | undefined;
  readonly logger?: string | undefined;
  readonly fingerprint?: string | undefined;
  readonly fromDate?: string | undefined;
  readonly toDate?: string | undefined;
  readonly sortBy: LogEntrySortField;
  readonly sortOrder: SortDirection;
};

const DEFAULT_BATCH_SIZE = 1000;

export const insertLogEntriesBatch = async (
  logFileId: string,
  ownerId: string,
  entries: readonly ParsedLogEntryInput[],
  batchSize: number = DEFAULT_BATCH_SIZE,
): Promise<void> => {
  if (entries.length === 0) {
    return;
  }

  for (let offset = 0; offset < entries.length; offset += batchSize) {
    const chunk = entries.slice(offset, offset + batchSize).map((entry) => ({
      ...entry,
      logFileId,
      ownerId,
    }));
    await LogEntryModel.insertMany(chunk, { ordered: false });
  }
};

const extractLogEntrySortValue = (
  doc: LogEntryRecord,
  sortBy: LogEntrySortField,
): string | number | null => {
  const value = doc[sortBy];
  if (value instanceof Date) {
    return value.toISOString();
  }
  return value;
};

export const findLogEntriesPaginated = async (
  query: FindLogEntriesQuery,
): Promise<CursorPageResult<LogEntryRecord>> => {
  const baseFilter: Record<string, unknown> = {
    ownerId: new Types.ObjectId(query.ownerId),
  };

  if (query.logFileId) {
    baseFilter.logFileId = new Types.ObjectId(query.logFileId);
  }

  if (query.severity) {
    baseFilter.severity = query.severity;
  }

  if (typeof query.isMalformed === 'boolean') {
    baseFilter.isMalformed = query.isMalformed;
  }

  const trimmedLogger = query.logger?.trim();
  if (trimmedLogger) {
    baseFilter.logger = trimmedLogger;
  }

  const trimmedFingerprint = query.fingerprint?.trim();
  if (trimmedFingerprint) {
    baseFilter.fingerprint = trimmedFingerprint;
  }

  const dateRange = buildDateRangeFilter(query.fromDate, query.toDate);
  if (dateRange) {
    baseFilter.timestamp = dateRange;
  }

  const trimmedSearch = query.search?.trim();
  if (trimmedSearch) {
    baseFilter.$text = { $search: trimmedSearch };
  }

  const filter: Record<string, unknown> = { ...baseFilter };
  if (query.cursor) {
    const decoded = decodeCursor(query.cursor, query.sortBy, query.sortOrder);
    const cursorCondition = buildCursorCondition(
      query.sortBy,
      query.sortOrder,
      decoded,
      query.sortBy === LogEntrySortField.TIMESTAMP,
    );
    Object.assign(filter, cursorCondition);
  }

  const sortDir = query.sortOrder === SortDirection.DESC ? -1 : 1;
  const rows = await LogEntryModel.find(filter)
    .sort({ [query.sortBy]: sortDir, _id: sortDir })
    .limit(query.limit + 1)
    .lean<LogEntryRecord[]>()
    .exec();

  const hasNextPage = rows.length > query.limit;
  const items = hasNextPage ? rows.slice(0, query.limit) : rows;
  const lastItem = items.at(-1);
  const nextCursor =
    hasNextPage && lastItem
      ? encodeCursor({
          sortBy: query.sortBy,
          sortOrder: query.sortOrder,
          sortValue: extractLogEntrySortValue(lastItem, query.sortBy),
          id: lastItem._id.toString(),
        })
      : null;

  return {
    items,
    pageInfo: {
      limit: query.limit,
      nextCursor,
      hasNextPage,
    },
  };
};

export const deleteLogEntriesByFileId = async (
  logFileId: string,
  ownerId: string,
): Promise<void> => {
  await LogEntryModel.deleteMany({
    logFileId: new Types.ObjectId(logFileId),
    ownerId: new Types.ObjectId(ownerId),
  }).exec();
};
