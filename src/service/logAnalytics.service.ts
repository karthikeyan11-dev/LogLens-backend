import {
  DEFAULT_ERROR_GROUPS_LIMIT,
  ErrorGroupSortField,
  MAX_ERROR_GROUPS_LIMIT,
  TIMELINE_AUTO_HOURLY_SPAN_MS,
  TimelineGranularity,
} from '../constants/log';
import type {
  ErrorGroupListResponseDto,
  LogAnalyticsResponseDto,
  TimelineBucketDto,
} from '../dto/logs/log.dto';
import {
  type ErrorGroupSeverity,
  findAllErrorGroupsByFile,
  findErrorGroupsByFilePaginated,
} from '../repo/errorGroup.repo';
import {
  aggregateTimelineBuckets,
  findMalformedEntriesByFile,
  type TimelineAggregationRow,
} from '../repo/logEntry.repo';
import { aggregateWorkspaceSeveritySummary, findLogFileByIdForOwner } from '../repo/logFile.repo';
import { toErrorGroupDto } from '../transformer/errorGroup.transformer';
import { AppError } from '../utils/AppError';
import { buildCsvDownloadFilename, serializeCsvRows } from '../utils/csvExport';

export type ListFileErrorGroupsInput = {
  readonly severity?: ErrorGroupSeverity | undefined;
  readonly sortBy?: ErrorGroupSortField | undefined;
  readonly page?: number | undefined;
  readonly limit?: number | undefined;
};

export type CsvExportResult = {
  readonly filename: string;
  readonly csvContent: string;
};

const resolveGranularity = (
  requested: TimelineGranularity | undefined,
  earliest: Date | null,
  latest: Date | null,
): TimelineGranularity => {
  if (requested) {
    return requested;
  }
  if (earliest && latest && latest.getTime() - earliest.getTime() > TIMELINE_AUTO_HOURLY_SPAN_MS) {
    return TimelineGranularity.DAY;
  }
  return TimelineGranularity.HOUR;
};

const toTimelineBucketDto = (row: TimelineAggregationRow): TimelineBucketDto => ({
  bucket: row._id.toISOString(),
  total: row.total,
  error: row.error,
  warn: row.warn,
  info: row.info,
  other: row.other,
});

export const getWorkspaceAnalyticsService = async (
  ownerId: string,
  requestedGranularity?: TimelineGranularity,
): Promise<LogAnalyticsResponseDto> => {
  const summary = await aggregateWorkspaceSeveritySummary(ownerId);
  const granularity = resolveGranularity(
    requestedGranularity,
    summary.earliestTimestamp,
    summary.latestTimestamp,
  );
  const timelineResult = await aggregateTimelineBuckets(ownerId, granularity);

  return {
    severityCounts: summary.severityCounts,
    totalParsedEntries: summary.totalParsedEntries,
    malformedLineCount: summary.malformedLineCount,
    untimestampedCount: timelineResult.untimestampedCount,
    granularity,
    timeline: timelineResult.buckets.map(toTimelineBucketDto),
  };
};

export const getFileAnalyticsService = async (
  ownerId: string,
  fileId: string,
  requestedGranularity?: TimelineGranularity,
): Promise<LogAnalyticsResponseDto> => {
  const fileDoc = await findLogFileByIdForOwner(fileId, ownerId);
  if (!fileDoc) {
    throw AppError.notFound('Log file not found');
  }

  const granularity = resolveGranularity(
    requestedGranularity,
    fileDoc.earliestTimestamp,
    fileDoc.latestTimestamp,
  );
  const timelineResult = await aggregateTimelineBuckets(ownerId, granularity, fileId);

  return {
    severityCounts: {
      error: fileDoc.severityCounts.error,
      warn: fileDoc.severityCounts.warn,
      info: fileDoc.severityCounts.info,
      debug: fileDoc.severityCounts.debug,
      trace: fileDoc.severityCounts.trace,
      fatal: fileDoc.severityCounts.fatal,
      unknown: fileDoc.severityCounts.unknown,
    },
    totalParsedEntries: fileDoc.parsedEntryCount,
    malformedLineCount: fileDoc.malformedLineCount,
    untimestampedCount: timelineResult.untimestampedCount,
    granularity,
    timeline: timelineResult.buckets.map(toTimelineBucketDto),
  };
};

export const listFileErrorGroupsService = async (
  ownerId: string,
  fileId: string,
  input: ListFileErrorGroupsInput = {},
): Promise<ErrorGroupListResponseDto> => {
  const fileDoc = await findLogFileByIdForOwner(fileId, ownerId);
  if (!fileDoc) {
    throw AppError.notFound('Log file not found');
  }

  const page = Math.max(input.page ?? 1, 1);
  const limit = Math.min(
    Math.max(input.limit ?? DEFAULT_ERROR_GROUPS_LIMIT, 1),
    MAX_ERROR_GROUPS_LIMIT,
  );

  const result = await findErrorGroupsByFilePaginated({
    logFileId: fileId,
    ownerId,
    severity: input.severity,
    sortBy: input.sortBy ?? ErrorGroupSortField.OCCURRENCE_COUNT,
    page,
    limit,
  });

  return {
    items: result.items.map(toErrorGroupDto),
    page,
    limit,
    total: result.total,
    hasMore: page * limit < result.total,
  };
};

const formatPercentage = (count: number, total: number): string => {
  if (total === 0) {
    return '0.00%';
  }
  return `${((count / total) * 100).toFixed(2)}%`;
};

export const exportLogFileCsvService = async (
  ownerId: string,
  fileId: string,
): Promise<CsvExportResult> => {
  const fileDoc = await findLogFileByIdForOwner(fileId, ownerId);
  if (!fileDoc) {
    throw AppError.notFound('Log file not found');
  }

  const granularity = resolveGranularity(
    undefined,
    fileDoc.earliestTimestamp,
    fileDoc.latestTimestamp,
  );

  const [errorGroups, timelineResult, malformedEntries] = await Promise.all([
    findAllErrorGroupsByFile(fileId, ownerId),
    aggregateTimelineBuckets(ownerId, granularity, fileId),
    findMalformedEntriesByFile(fileId, ownerId),
  ]);

  const totalSeverityEvents =
    fileDoc.severityCounts.fatal +
    fileDoc.severityCounts.error +
    fileDoc.severityCounts.warn +
    fileDoc.severityCounts.info +
    fileDoc.severityCounts.debug +
    fileDoc.severityCounts.trace +
    fileDoc.severityCounts.unknown;

  const rows: (readonly unknown[])[] = [
    ['[FILE SUMMARY]'],
    ['Field', 'Value'],
    ['File ID', fileDoc._id.toString()],
    ['Filename', fileDoc.originalFilename],
    ['Status', fileDoc.processingStatus],
    ['File Size (Bytes)', fileDoc.fileSizeBytes],
    ['Total Lines', fileDoc.totalLineCount],
    ['Parsed Entries', fileDoc.parsedEntryCount],
    ['Malformed Lines', fileDoc.malformedLineCount],
    ['Untimestamped Entries', timelineResult.untimestampedCount],
    ['Earliest Timestamp (UTC)', fileDoc.earliestTimestamp],
    ['Latest Timestamp (UTC)', fileDoc.latestTimestamp],
    ['Processed At (UTC)', fileDoc.processedAt],
    [],
    ['[SEVERITY DISTRIBUTION]'],
    ['Severity', 'Count', 'Percentage'],
    [
      'FATAL',
      fileDoc.severityCounts.fatal,
      formatPercentage(fileDoc.severityCounts.fatal, totalSeverityEvents),
    ],
    [
      'ERROR',
      fileDoc.severityCounts.error,
      formatPercentage(fileDoc.severityCounts.error, totalSeverityEvents),
    ],
    [
      'WARN',
      fileDoc.severityCounts.warn,
      formatPercentage(fileDoc.severityCounts.warn, totalSeverityEvents),
    ],
    [
      'INFO',
      fileDoc.severityCounts.info,
      formatPercentage(fileDoc.severityCounts.info, totalSeverityEvents),
    ],
    [
      'DEBUG',
      fileDoc.severityCounts.debug,
      formatPercentage(fileDoc.severityCounts.debug, totalSeverityEvents),
    ],
    [
      'TRACE',
      fileDoc.severityCounts.trace,
      formatPercentage(fileDoc.severityCounts.trace, totalSeverityEvents),
    ],
    [
      'UNKNOWN',
      fileDoc.severityCounts.unknown,
      formatPercentage(fileDoc.severityCounts.unknown, totalSeverityEvents),
    ],
    [],
    ['[REPEATED ERROR GROUPS]'],
    [
      'Severity',
      'Occurrences',
      'First Seen (UTC)',
      'Last Seen (UTC)',
      'Fingerprint',
      'Normalized Pattern',
      'Sample Raw Message',
    ],
    ...errorGroups.map((group) => [
      group.severity,
      group.occurrenceCount,
      group.firstSeenAt,
      group.lastSeenAt,
      group.fingerprint,
      group.normalizedMessage,
      group.sampleRawMessage,
    ]),
    [],
    ['[ACTIVITY TIMELINE]'],
    [
      `Bucket (${granularity.toUpperCase()} UTC)`,
      'Total',
      'Errors & Fatals',
      'Warnings',
      'Info',
      'Other',
    ],
    ...timelineResult.buckets.map((bucket) => [
      bucket._id,
      bucket.total,
      bucket.error,
      bucket.warn,
      bucket.info,
      bucket.other,
    ]),
    [],
    ['[MALFORMED LINES]'],
    ['Line Number', 'Parse Error Reason', 'Raw Content'],
    ...malformedEntries.map((entry) => [
      entry.lineNumber,
      entry.parseErrorReason,
      entry.rawContent,
    ]),
  ];

  return {
    filename: buildCsvDownloadFilename(fileDoc.originalFilename),
    csvContent: serializeCsvRows(rows),
  };
};
