import { Types } from 'mongoose';

import { ProcessingStatus } from '../../src/constants/log';
import { toLogFileSummaryDto } from '../../src/transformer/logFile.transformer';

describe('logFile.transformer', () => {
  it('transforms LogFileRecord with nullable and non-null timestamps', () => {
    const now = new Date('2026-12-13T10:00:00.000Z');
    const id = new Types.ObjectId();
    const ownerId = new Types.ObjectId();

    const dtoWithDates = toLogFileSummaryDto({
      _id: id,
      ownerId,
      originalFilename: 'app.log',
      mimeType: 'text/plain',
      fileSizeBytes: 512,
      processingStatus: ProcessingStatus.COMPLETED,
      processingError: null,
      totalLineCount: 10,
      parsedEntryCount: 10,
      malformedLineCount: 0,
      severityCounts: { error: 1, warn: 2, info: 7, debug: 0, trace: 0, fatal: 0, unknown: 0 },
      loggers: ['app'],
      earliestTimestamp: now,
      latestTimestamp: now,
      processedAt: now,
      createdAt: now,
      updatedAt: now,
    });

    expect(dtoWithDates.id).toBe(id.toString());
    expect(dtoWithDates.earliestTimestamp).toBe(now.toISOString());
    expect(dtoWithDates.latestTimestamp).toBe(now.toISOString());
    expect(dtoWithDates.processedAt).toBe(now.toISOString());

    const dtoWithoutDates = toLogFileSummaryDto({
      _id: id,
      ownerId,
      originalFilename: 'app.log',
      mimeType: 'text/plain',
      fileSizeBytes: 512,
      processingStatus: ProcessingStatus.PROCESSING,
      processingError: null,
      totalLineCount: 0,
      parsedEntryCount: 0,
      malformedLineCount: 0,
      severityCounts: { error: 0, warn: 0, info: 0, debug: 0, trace: 0, fatal: 0, unknown: 0 },
      loggers: [],
      earliestTimestamp: null,
      latestTimestamp: null,
      processedAt: null,
      createdAt: now,
      updatedAt: now,
    });

    expect(dtoWithoutDates.earliestTimestamp).toBeNull();
    expect(dtoWithoutDates.latestTimestamp).toBeNull();
    expect(dtoWithoutDates.processedAt).toBeNull();
  });
});
