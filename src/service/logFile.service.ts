import path from 'node:path';

import {
  ALLOWED_LOG_EXTENSIONS,
  DEFAULT_LOG_FILES_LIMIT,
  LOG_BINARY_SAMPLE_BYTES,
  LogFileSortField,
  LogSeverity,
  MAX_CURSOR_PAGE_LIMIT,
  ProcessingStatus,
  SortDirection,
} from '../constants/log';
import { LOG_UPLOAD_DIRECTORY } from '../constants/storage';
import type { LogFileListResponseDto, LogFileSummaryDto } from '../dto/logs/log.dto';
import { getLogProcessingQueue, type LogProcessingJobData } from '../queue/logProcessing.queue';
import {
  type CreateErrorGroupInput,
  deleteErrorGroupsByFileId,
  type ErrorGroupSeverity,
  replaceErrorGroupsForFile,
} from '../repo/errorGroup.repo';
import { deleteLogEntriesByFileId, insertLogEntriesBatch } from '../repo/logEntry.repo';
import {
  createLogFile,
  deleteLogFileForOwner,
  findLogFileByIdForOwner,
  findLogFilesPaginated,
  markLogFileCompleted,
  markLogFileFailed,
  markLogFileProcessing,
} from '../repo/logFile.repo';
import { findUserById } from '../repo/user.repo';
import { getStorageProvider } from '../storage';
import { toLogFileSummaryDto } from '../transformer/logFile.transformer';
import { AppError } from '../utils/AppError';
import { logger } from '../utils/logger';
import { enqueueLogProcessedEmail } from './email.service';
import { type ParsedLogEntryInput, parseLogContent } from './logParser.service';

export type UploadedLogFileInput = {
  readonly originalname: string;
  readonly mimetype: string;
  readonly size: number;
  readonly buffer: Buffer;
};

export type UploadAndParseLogFileParams = {
  readonly ownerId: string;
  readonly file: UploadedLogFileInput | undefined;
};

export type ListLogFilesInput = {
  readonly cursor?: string | undefined;
  readonly limit?: number | undefined;
  readonly search?: string | undefined;
  readonly status?: ProcessingStatus | undefined;
  readonly fromDate?: string | undefined;
  readonly toDate?: string | undefined;
  readonly sortBy?: LogFileSortField | undefined;
  readonly sortOrder?: SortDirection | undefined;
};

const isBinaryBuffer = (buffer: Buffer): boolean => {
  const sampleLength = Math.min(buffer.length, LOG_BINARY_SAMPLE_BYTES);
  for (let i = 0; i < sampleLength; i += 1) {
    if (buffer[i] === 0) {
      return true;
    }
  }
  return false;
};

const validateUploadedLogFile = (file: UploadedLogFileInput | undefined): UploadedLogFileInput => {
  if (!file) {
    throw AppError.badRequest('A log file is required');
  }

  const sanitizedName = path.basename(file.originalname).trim();
  if (sanitizedName.length === 0) {
    throw AppError.badRequest('Uploaded file must have a valid filename');
  }

  const ext = path.extname(sanitizedName).toLowerCase();
  if (!ALLOWED_LOG_EXTENSIONS.has(ext)) {
    throw AppError.unsupportedMediaType('Only .log and .txt files are supported');
  }

  if (file.size <= 0 || file.buffer.length === 0) {
    throw AppError.badRequest('Uploaded log file cannot be empty');
  }

  if (isBinaryBuffer(file.buffer)) {
    throw AppError.unsupportedMediaType('Binary files are not supported');
  }

  const rawText = file.buffer.toString('utf8');
  if (rawText.trim().length === 0) {
    throw AppError.badRequest('Uploaded log file cannot be empty or whitespace-only');
  }

  return {
    ...file,
    originalname: sanitizedName,
  };
};

export const uploadLogFileAsyncService = async ({
  ownerId,
  file,
}: UploadAndParseLogFileParams): Promise<LogFileSummaryDto> => {
  const validatedFile = validateUploadedLogFile(file);
  const mimeType = validatedFile.mimetype || 'text/plain';

  const logFile = await createLogFile({
    ownerId,
    originalFilename: validatedFile.originalname,
    mimeType,
    fileSizeBytes: validatedFile.size,
  });

  const logFileId = logFile._id.toString();
  const storage = getStorageProvider();
  const storagePath = storage.buildPath(
    `${logFileId}-${validatedFile.originalname}`,
    LOG_UPLOAD_DIRECTORY,
  );

  try {
    await storage.uploadObject(storagePath, validatedFile.buffer, mimeType);
    await getLogProcessingQueue().add('process', {
      logFileId,
      ownerId,
      storagePath,
      originalFilename: validatedFile.originalname,
    });
    return toLogFileSummaryDto(logFile);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to queue log file';
    await storage.deleteObject(storagePath).catch(() => undefined);
    await markLogFileFailed(logFileId, message);
    logger.error({ logFileId, ownerId, err }, 'Failed to enqueue log processing job');
    throw err;
  }
};

const ERROR_GROUP_SEVERITIES = new Set<LogSeverity | null>([
  LogSeverity.FATAL,
  LogSeverity.ERROR,
  LogSeverity.WARN,
]);

const isErrorGroupSeverity = (severity: LogSeverity | null): severity is ErrorGroupSeverity =>
  ERROR_GROUP_SEVERITIES.has(severity);

const buildErrorGroupsFromEntries = (
  entries: readonly ParsedLogEntryInput[],
): CreateErrorGroupInput[] => {
  const grouped = new Map<
    string,
    {
      fingerprint: string;
      normalizedMessage: string;
      sampleRawMessage: string;
      severity: ErrorGroupSeverity;
      occurrenceCount: number;
      firstSeenAt: Date | null;
      lastSeenAt: Date | null;
    }
  >();

  for (const entry of entries) {
    if (
      entry.isMalformed ||
      !entry.fingerprint ||
      !entry.normalizedMessage ||
      !isErrorGroupSeverity(entry.severity)
    ) {
      continue;
    }

    const existing = grouped.get(entry.fingerprint);
    if (!existing) {
      grouped.set(entry.fingerprint, {
        fingerprint: entry.fingerprint,
        normalizedMessage: entry.normalizedMessage,
        sampleRawMessage: entry.message,
        severity: entry.severity,
        occurrenceCount: 1,
        firstSeenAt: entry.timestamp,
        lastSeenAt: entry.timestamp,
      });
      continue;
    }

    existing.occurrenceCount += 1;
    if (entry.timestamp) {
      if (!existing.firstSeenAt || entry.timestamp < existing.firstSeenAt) {
        existing.firstSeenAt = entry.timestamp;
      }
      if (!existing.lastSeenAt || entry.timestamp > existing.lastSeenAt) {
        existing.lastSeenAt = entry.timestamp;
      }
    }
  }

  return Array.from(grouped.values());
};

export const processQueuedLogFileService = async (
  { logFileId, ownerId, storagePath, originalFilename }: LogProcessingJobData,
  notifyOnFailure = true,
): Promise<void> => {
  await markLogFileProcessing(logFileId);
  const storage = getStorageProvider();

  try {
    const buffer = await storage.downloadObject(storagePath);
    const parsed = parseLogContent(buffer.toString('utf8'));
    await insertLogEntriesBatch(logFileId, ownerId, parsed.entries);
    await replaceErrorGroupsForFile(
      logFileId,
      ownerId,
      buildErrorGroupsFromEntries(parsed.entries),
    );

    const completed = await markLogFileCompleted(logFileId, {
      processingStatus: parsed.processingStatus,
      totalLineCount: parsed.totalLineCount,
      parsedEntryCount: parsed.parsedEntryCount,
      malformedLineCount: parsed.malformedLineCount,
      severityCounts: parsed.severityCounts,
      loggers: parsed.loggers,
      earliestTimestamp: parsed.earliestTimestamp,
      latestTimestamp: parsed.latestTimestamp,
      processedAt: new Date(),
    });

    if (!completed) {
      throw new Error('Failed to finalize queued log file');
    }

    await storage.deleteObject(storagePath).catch(() => undefined);

    const owner = await findUserById(ownerId);
    if (owner) {
      await enqueueLogProcessedEmail({
        to: owner.email,
        toName: owner.name,
        filename: originalFilename,
        status: completed.processingStatus,
        parsedEntryCount: completed.parsedEntryCount,
        malformedLineCount: completed.malformedLineCount,
      });
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Log parsing failed';
    await markLogFileFailed(logFileId, message);
    logger.error({ logFileId, ownerId, err }, 'Queued log file processing failed');

    if (notifyOnFailure) {
      const owner = await findUserById(ownerId);
      if (owner) {
        await enqueueLogProcessedEmail({
          to: owner.email,
          toName: owner.name,
          filename: originalFilename,
          status: ProcessingStatus.FAILED,
          parsedEntryCount: 0,
          malformedLineCount: 0,
          errorMessage: message,
        });
      }
    }

    throw err;
  }
};

export const listLogFilesService = async (
  ownerId: string,
  input: ListLogFilesInput,
): Promise<LogFileListResponseDto> => {
  const limit = Math.min(
    Math.max(input.limit ?? DEFAULT_LOG_FILES_LIMIT, 1),
    MAX_CURSOR_PAGE_LIMIT,
  );
  const page = await findLogFilesPaginated({
    ownerId,
    cursor: input.cursor,
    limit,
    search: input.search,
    status: input.status,
    fromDate: input.fromDate,
    toDate: input.toDate,
    sortBy: input.sortBy ?? LogFileSortField.CREATED_AT,
    sortOrder: input.sortOrder ?? SortDirection.DESC,
  });

  return {
    items: page.items.map(toLogFileSummaryDto),
    pageInfo: page.pageInfo,
  };
};

export const getLogFileByIdService = async (
  ownerId: string,
  fileId: string,
): Promise<LogFileSummaryDto> => {
  const doc = await findLogFileByIdForOwner(fileId, ownerId);
  if (!doc) {
    throw AppError.notFound('Log file not found');
  }
  return toLogFileSummaryDto(doc);
};

export const deleteLogFileService = async (ownerId: string, fileId: string): Promise<void> => {
  const deleted = await deleteLogFileForOwner(fileId, ownerId);
  if (!deleted) {
    throw AppError.notFound('Log file not found');
  }
  await Promise.all([
    deleteLogEntriesByFileId(fileId, ownerId),
    deleteErrorGroupsByFileId(fileId, ownerId),
  ]);
};
