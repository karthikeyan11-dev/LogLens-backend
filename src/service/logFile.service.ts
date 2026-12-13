import path from 'node:path';

import { ALLOWED_LOG_EXTENSIONS, LOG_BINARY_SAMPLE_BYTES } from '../constants/log';
import type { LogFileSummaryDto } from '../dto/logs/log.dto';
import { insertLogEntriesBatch } from '../repo/logEntry.repo';
import { createLogFile, markLogFileCompleted, markLogFileFailed } from '../repo/logFile.repo';
import { toLogFileSummaryDto } from '../transformer/logFile.transformer';
import { AppError } from '../utils/AppError';
import { logger } from '../utils/logger';
import { parseLogContent } from './logParser.service';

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

  return {
    ...file,
    originalname: sanitizedName,
  };
};

export const uploadAndParseLogFileService = async ({
  ownerId,
  file,
}: UploadAndParseLogFileParams): Promise<LogFileSummaryDto> => {
  const validatedFile = validateUploadedLogFile(file);
  const rawText = validatedFile.buffer.toString('utf8');

  if (rawText.trim().length === 0) {
    throw AppError.badRequest('Uploaded log file cannot be empty or whitespace-only');
  }

  const logFile = await createLogFile({
    ownerId,
    originalFilename: validatedFile.originalname,
    mimeType: validatedFile.mimetype || 'text/plain',
    fileSizeBytes: validatedFile.size,
  });

  const logFileId = logFile._id.toString();

  try {
    const parsed = parseLogContent(rawText);
    await insertLogEntriesBatch(logFileId, ownerId, parsed.entries);

    const completed = await markLogFileCompleted(logFileId, {
      processingStatus: parsed.processingStatus,
      totalLineCount: parsed.totalLineCount,
      parsedEntryCount: parsed.parsedEntryCount,
      malformedLineCount: parsed.malformedLineCount,
      severityCounts: parsed.severityCounts,
      earliestTimestamp: parsed.earliestTimestamp,
      latestTimestamp: parsed.latestTimestamp,
      processedAt: new Date(),
    });

    if (!completed) {
      throw new Error('Failed to finalize uploaded log file');
    }

    return toLogFileSummaryDto(completed);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Log parsing failed';
    await markLogFileFailed(logFileId, message);
    logger.error({ logFileId, ownerId, err }, 'Log file processing failed');
    throw err;
  }
};
