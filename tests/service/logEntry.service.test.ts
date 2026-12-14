import { Types } from 'mongoose';

import {
  LogEntrySortField,
  LogSeverity,
  ProcessingStatus,
  SortDirection,
} from '../../src/constants/log';
import * as logEntryRepo from '../../src/repo/logEntry.repo';
import * as logFileRepo from '../../src/repo/logFile.repo';
import {
  listAllLogEntriesService,
  listLogEntryLoggersService,
  listLogFileEntriesService,
} from '../../src/service/logEntry.service';

jest.mock('../../src/repo/logEntry.repo');
jest.mock('../../src/repo/logFile.repo');

describe('logEntry.service', () => {
  const ownerId = new Types.ObjectId().toString();
  const fileId = new Types.ObjectId().toString();
  const now = new Date('2026-12-13T10:00:00.000Z');

  const sampleLogFile: logFileRepo.LogFileRecord = {
    _id: new Types.ObjectId(fileId),
    ownerId: new Types.ObjectId(ownerId),
    originalFilename: 'app.log',
    mimeType: 'text/plain',
    fileSizeBytes: 100,
    processingStatus: ProcessingStatus.COMPLETED,
    processingError: null,
    totalLineCount: 1,
    parsedEntryCount: 1,
    malformedLineCount: 0,
    severityCounts: { error: 0, warn: 0, info: 1, debug: 0, trace: 0, fatal: 0, unknown: 0 },
    loggers: ['app'],
    earliestTimestamp: now,
    latestTimestamp: now,
    processedAt: now,
    createdAt: now,
    updatedAt: now,
  };

  const sampleEntry: logEntryRepo.LogEntryRecord = {
    _id: new Types.ObjectId(),
    logFileId: new Types.ObjectId(fileId),
    ownerId: new Types.ObjectId(ownerId),
    lineNumber: 1,
    endLineNumber: 1,
    timestamp: now,
    severity: LogSeverity.INFO,
    rawSeverity: 'INFO',
    message: 'Ready',
    rawContent: '2026-12-13T10:00:00Z INFO Ready',
    logger: 'app',
    thread: null,
    normalizedMessage: 'Ready',
    fingerprint: null,
    isMalformed: false,
    parseErrorReason: null,
    createdAt: now,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('lists all log entries for user and enforces fileId ownership when provided', async () => {
    jest.mocked(logEntryRepo.findLogEntriesPaginated).mockResolvedValueOnce({
      items: [sampleEntry],
      pageInfo: { limit: 50, nextCursor: null, hasNextPage: false },
    });

    const result = await listAllLogEntriesService(ownerId, {});
    expect(result.items).toHaveLength(1);
    expect(logEntryRepo.findLogEntriesPaginated).toHaveBeenCalledWith(
      expect.objectContaining({
        ownerId,
        limit: 20,
        sortBy: LogEntrySortField.TIMESTAMP,
        sortOrder: SortDirection.DESC,
      }),
    );

    await expect(listAllLogEntriesService(ownerId, { limit: 30 })).rejects.toThrow(
      'Limit must be one of 20, 50, or 100',
    );

    jest.mocked(logFileRepo.findLogFileByIdForOwner).mockResolvedValueOnce(null);
    await expect(listAllLogEntriesService(ownerId, { fileId })).rejects.toThrow(
      'Log file not found',
    );

    jest.mocked(logFileRepo.findLogFileByIdForOwner).mockResolvedValueOnce(sampleLogFile);
    jest.mocked(logEntryRepo.findLogEntriesPaginated).mockResolvedValueOnce({
      items: [],
      pageInfo: { limit: 100, nextCursor: null, hasNextPage: false },
    });
    await listAllLogEntriesService(ownerId, {
      fileId,
      limit: 100,
      sortBy: LogEntrySortField.LINE_NUMBER,
      sortOrder: SortDirection.ASC,
    });
    expect(logEntryRepo.findLogEntriesPaginated).toHaveBeenLastCalledWith(
      expect.objectContaining({
        ownerId,
        logFileId: fileId,
        limit: 100,
        sortBy: LogEntrySortField.LINE_NUMBER,
        sortOrder: SortDirection.ASC,
      }),
    );
  });

  it('lists entries for a specific file and blocks cross-user access with 404', async () => {
    jest.mocked(logFileRepo.findLogFileByIdForOwner).mockResolvedValueOnce(null);
    await expect(listLogFileEntriesService(ownerId, fileId, {})).rejects.toThrow(
      'Log file not found',
    );

    jest.mocked(logFileRepo.findLogFileByIdForOwner).mockResolvedValueOnce(sampleLogFile);
    jest.mocked(logEntryRepo.findLogEntriesPaginated).mockResolvedValueOnce({
      items: [sampleEntry],
      pageInfo: { limit: 50, nextCursor: 'next-c', hasNextPage: true },
    });

    const result = await listLogFileEntriesService(ownerId, fileId, { limit: 50 });
    expect(result.pageInfo).toEqual({ limit: 50, nextCursor: 'next-c', hasNextPage: true });
    expect(logEntryRepo.findLogEntriesPaginated).toHaveBeenCalledWith(
      expect.objectContaining({
        ownerId,
        logFileId: fileId,
        limit: 50,
        sortBy: LogEntrySortField.LINE_NUMBER,
        sortOrder: SortDirection.ASC,
      }),
    );
  });

  it('lists distinct loggers with pagination/search for owner and throws 404 when fileId is not owned', async () => {
    jest.mocked(logFileRepo.findDistinctLoggersForOwner).mockResolvedValueOnce({
      loggers: ['api', 'nginx'],
      total: 20,
    });
    expect(await listLogEntryLoggersService(ownerId)).toEqual({
      loggers: ['api', 'nginx'],
      page: 1,
      limit: 15,
      total: 20,
      hasMore: true,
    });

    jest.mocked(logFileRepo.findDistinctLoggersForOwner).mockResolvedValueOnce({
      loggers: ['nginx'],
      total: 1,
    });
    expect(
      await listLogEntryLoggersService(ownerId, {
        fileId,
        search: 'ngi',
        page: 2,
        limit: 100,
      }),
    ).toEqual({
      loggers: ['nginx'],
      page: 2,
      limit: 50,
      total: 1,
      hasMore: false,
    });

    jest.mocked(logFileRepo.findDistinctLoggersForOwner).mockResolvedValueOnce(null);
    await expect(listLogEntryLoggersService(ownerId, { fileId })).rejects.toThrow(
      'Log file not found',
    );
  });
});
