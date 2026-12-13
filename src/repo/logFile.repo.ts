import type { Types } from 'mongoose';

import { ProcessingStatus } from '../constants/log';
import { LogFileModel } from '../model/logFile.model';
import type { SeverityCountsMap } from '../service/logParser.service';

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
  earliestTimestamp: Date | null;
  latestTimestamp: Date | null;
  processedAt: Date;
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
