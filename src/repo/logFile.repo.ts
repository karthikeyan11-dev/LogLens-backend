import { Types } from 'mongoose';

import { LogFileSortField, ProcessingStatus, SortDirection } from '../constants/log';
import { LogFileModel } from '../model/logFile.model';
import type { SeverityCountsMap } from '../service/logParser.service';
import {
  buildCursorCondition,
  buildDateRangeFilter,
  type CursorPageResult,
  decodeCursor,
  encodeCursor,
  escapeRegex,
} from '../utils/pagination';

export type LogFileRecord = {
  _id: Types.ObjectId;
  ownerId: Types.ObjectId;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
  processingStatus: ProcessingStatus;
  processingError: string | null;
  totalLineCount: number;
  parsedEntryCount: number;
  malformedLineCount: number;
  severityCounts: SeverityCountsMap;
  loggers: string[];
  earliestTimestamp: Date | null;
  latestTimestamp: Date | null;
  processedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type CreateLogFileInput = {
  ownerId: string;
  originalFilename: string;
  mimeType: string;
  fileSizeBytes: number;
};

export type CompleteLogFileInput = {
  processingStatus: ProcessingStatus;
  totalLineCount: number;
  parsedEntryCount: number;
  malformedLineCount: number;
  severityCounts: SeverityCountsMap;
  loggers: string[];
  earliestTimestamp: Date | null;
  latestTimestamp: Date | null;
  processedAt: Date;
};

export type FindLogFilesQuery = {
  readonly ownerId: string;
  readonly cursor?: string | undefined;
  readonly limit: number;
  readonly search?: string | undefined;
  readonly status?: ProcessingStatus | undefined;
  readonly fromDate?: string | undefined;
  readonly toDate?: string | undefined;
  readonly sortBy: LogFileSortField;
  readonly sortOrder: SortDirection;
};

export type FindDistinctLoggersQuery = {
  readonly ownerId: string;
  readonly fileId?: string | undefined;
  readonly search?: string | undefined;
  readonly page: number;
  readonly limit: number;
};

export type DistinctLoggersPage = {
  readonly loggers: string[];
  readonly total: number;
};

type LoggersFacetAggregationResult = {
  readonly items: { _id: string }[];
  readonly totalCount: { count: number }[];
};

export type WorkspaceSeverityAggregation = {
  readonly severityCounts: SeverityCountsMap;
  readonly totalParsedEntries: number;
  readonly malformedLineCount: number;
  readonly earliestTimestamp: Date | null;
  readonly latestTimestamp: Date | null;
};

type WorkspaceSeverityAggregationRow = {
  readonly error: number;
  readonly warn: number;
  readonly info: number;
  readonly debug: number;
  readonly trace: number;
  readonly fatal: number;
  readonly unknown: number;
  readonly totalParsedEntries: number;
  readonly malformedLineCount: number;
  readonly earliestTimestamp: Date | null;
  readonly latestTimestamp: Date | null;
};

export const createLogFile = async (input: CreateLogFileInput): Promise<LogFileRecord> => {
  const created = await LogFileModel.create({
    ownerId: input.ownerId,
    originalFilename: input.originalFilename,
    mimeType: input.mimeType,
    fileSizeBytes: input.fileSizeBytes,
    processingStatus: ProcessingStatus.PENDING,
  });

  return created.toObject() as unknown as LogFileRecord;
};

export const markLogFileProcessing = async (logFileId: string): Promise<void> => {
  await LogFileModel.findByIdAndUpdate(logFileId, {
    $set: {
      processingStatus: ProcessingStatus.PROCESSING,
      processingError: null,
    },
  }).exec();
};

export const markLogFileCompleted = async (
  logFileId: string,
  input: CompleteLogFileInput,
): Promise<LogFileRecord | null> => {
  const updated = await LogFileModel.findByIdAndUpdate(
    logFileId,
    {
      $set: {
        processingStatus: input.processingStatus,
        processingError: null,
        totalLineCount: input.totalLineCount,
        parsedEntryCount: input.parsedEntryCount,
        malformedLineCount: input.malformedLineCount,
        severityCounts: input.severityCounts,
        loggers: input.loggers,
        earliestTimestamp: input.earliestTimestamp,
        latestTimestamp: input.latestTimestamp,
        processedAt: input.processedAt,
      },
    },
    { new: true },
  )
    .lean<LogFileRecord>()
    .exec();

  return updated ?? null;
};

export const markLogFileFailed = async (logFileId: string, errorMessage: string): Promise<void> => {
  await LogFileModel.findByIdAndUpdate(logFileId, {
    $set: {
      processingStatus: ProcessingStatus.FAILED,
      processingError: errorMessage,
      processedAt: new Date(),
    },
  }).exec();
};

const extractLogFileSortValue = (
  doc: LogFileRecord,
  sortBy: LogFileSortField,
): string | number | null => {
  const value = doc[sortBy];
  if (value instanceof Date) {
    return value.toISOString();
  }
  return value;
};

export const findLogFilesPaginated = async (
  query: FindLogFilesQuery,
): Promise<CursorPageResult<LogFileRecord>> => {
  const filter: Record<string, unknown> = {
    ownerId: new Types.ObjectId(query.ownerId),
  };

  if (query.status) {
    filter.processingStatus = query.status;
  }

  const trimmedSearch = query.search?.trim();
  if (trimmedSearch) {
    filter.originalFilename = { $regex: escapeRegex(trimmedSearch), $options: 'i' };
  }

  const dateRange = buildDateRangeFilter(query.fromDate, query.toDate);
  if (dateRange) {
    filter.createdAt = dateRange;
  }

  if (query.cursor) {
    const decoded = decodeCursor(query.cursor, query.sortBy, query.sortOrder);
    const cursorCondition = buildCursorCondition(
      query.sortBy,
      query.sortOrder,
      decoded,
      query.sortBy === LogFileSortField.CREATED_AT,
    );
    Object.assign(filter, cursorCondition);
  }

  const sortDir = query.sortOrder === SortDirection.DESC ? -1 : 1;
  const rows = await LogFileModel.find(filter)
    .sort({ [query.sortBy]: sortDir, _id: sortDir })
    .limit(query.limit + 1)
    .lean<LogFileRecord[]>()
    .exec();

  const hasNextPage = rows.length > query.limit;
  const items = hasNextPage ? rows.slice(0, query.limit) : rows;
  const lastItem = items.at(-1);
  const nextCursor =
    hasNextPage && lastItem
      ? encodeCursor({
          sortBy: query.sortBy,
          sortOrder: query.sortOrder,
          sortValue: extractLogFileSortValue(lastItem, query.sortBy),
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

export const findLogFileByIdForOwner = async (
  fileId: string,
  ownerId: string,
): Promise<LogFileRecord | null> => {
  const doc = await LogFileModel.findOne({
    _id: new Types.ObjectId(fileId),
    ownerId: new Types.ObjectId(ownerId),
  })
    .lean<LogFileRecord>()
    .exec();

  return doc ?? null;
};

export const deleteLogFileForOwner = async (
  fileId: string,
  ownerId: string,
): Promise<LogFileRecord | null> => {
  const deleted = await LogFileModel.findOneAndDelete({
    _id: new Types.ObjectId(fileId),
    ownerId: new Types.ObjectId(ownerId),
  })
    .lean<LogFileRecord>()
    .exec();

  return deleted ?? null;
};

export const findDistinctLoggersForOwner = async (
  query: FindDistinctLoggersQuery,
): Promise<DistinctLoggersPage | null> => {
  const ownerObjectId = new Types.ObjectId(query.ownerId);
  const matchStage: Record<string, unknown> = { ownerId: ownerObjectId };

  if (query.fileId) {
    const fileObjectId = new Types.ObjectId(query.fileId);
    const exists = await LogFileModel.findOne(
      { _id: fileObjectId, ownerId: ownerObjectId },
      { _id: 1 },
    )
      .lean()
      .exec();
    if (!exists) {
      return null;
    }
    matchStage._id = fileObjectId;
  }

  const pipeline: Record<string, unknown>[] = [{ $match: matchStage }, { $unwind: '$loggers' }];

  const trimmedSearch = query.search?.trim();
  if (trimmedSearch) {
    pipeline.push({
      $match: {
        loggers: { $regex: escapeRegex(trimmedSearch), $options: 'i' },
      },
    });
  } else {
    pipeline.push({ $match: { loggers: { $type: 'string', $ne: '' } } });
  }

  const skip = (query.page - 1) * query.limit;
  pipeline.push(
    { $group: { _id: '$loggers' } },
    { $sort: { _id: 1 } },
    {
      $facet: {
        items: [{ $skip: skip }, { $limit: query.limit }],
        totalCount: [{ $count: 'count' }],
      },
    },
  );

  const [aggregated] = await LogFileModel.aggregate<LoggersFacetAggregationResult>(
    pipeline as never,
  ).exec();

  const loggers = (aggregated?.items ?? []).map((entry) => entry._id);
  const total = aggregated?.totalCount[0]?.count ?? 0;

  return { loggers, total };
};

export const aggregateWorkspaceSeveritySummary = async (
  ownerId: string,
): Promise<WorkspaceSeverityAggregation> => {
  const [row] = await LogFileModel.aggregate<WorkspaceSeverityAggregationRow>([
    { $match: { ownerId: new Types.ObjectId(ownerId) } },
    {
      $group: {
        _id: null,
        error: { $sum: '$severityCounts.error' },
        warn: { $sum: '$severityCounts.warn' },
        info: { $sum: '$severityCounts.info' },
        debug: { $sum: '$severityCounts.debug' },
        trace: { $sum: '$severityCounts.trace' },
        fatal: { $sum: '$severityCounts.fatal' },
        unknown: { $sum: '$severityCounts.unknown' },
        totalParsedEntries: { $sum: '$parsedEntryCount' },
        malformedLineCount: { $sum: '$malformedLineCount' },
        earliestTimestamp: { $min: '$earliestTimestamp' },
        latestTimestamp: { $max: '$latestTimestamp' },
      },
    },
  ]).exec();

  return {
    severityCounts: {
      error: row?.error ?? 0,
      warn: row?.warn ?? 0,
      info: row?.info ?? 0,
      debug: row?.debug ?? 0,
      trace: row?.trace ?? 0,
      fatal: row?.fatal ?? 0,
      unknown: row?.unknown ?? 0,
    },
    totalParsedEntries: row?.totalParsedEntries ?? 0,
    malformedLineCount: row?.malformedLineCount ?? 0,
    earliestTimestamp: row?.earliestTimestamp ?? null,
    latestTimestamp: row?.latestTimestamp ?? null,
  };
};
