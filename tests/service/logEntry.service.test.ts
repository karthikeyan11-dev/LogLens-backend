import { Types } from 'mongoose';

import { LogEntrySortField, LogSeverity, SortDirection } from '../../src/constants/log';
import * as logEntryRepo from '../../src/repo/logEntry.repo';
import * as logFileRepo from '../../src/repo/logFile.repo';
import {
  listAllLogEntriesService,
  listLogFileEntriesService,
} from '../../src/service/logEntry.service';

jest.mock('../../src/repo/logEntry.repo');
jest.mock('../../src/repo/logFile.repo');

describe('logEntry.service', () => {
  const ownerId = new Types.ObjectId().toString();
  const fileId = new Types.ObjectId().toString();
  const now = new Date('2026-12-13T10:00:00.000Z');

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
        limit: 50,
        sortBy: LogEntrySortField.TIMESTAMP,
        sortOrder: SortDirection.DESC,
      }),
    );

    jest.mocked(logFileRepo.findLogFileByIdForOwner).mockResolvedValueOnce(null);
    await expect(listAllLogEntriesService(ownerId, { fileId })).rejects.toThrow(
      'Log file not found',
    );

    jest.mocked(logFileRepo.findLogFileByIdForOwner).mockResolvedValueOnce({} as never);
    jest.mocked(logEntryRepo.findLogEntriesPaginated).mockResolvedValueOnce({
      items: [],
      pageInfo: { limit: 100, nextCursor: null, hasNextPage: false },
    });
    await listAllLogEntriesService(ownerId, {
      fileId,
      limit: 500,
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

    jest.mocked(logFileRepo.findLogFileByIdForOwner).mockResolvedValueOnce({} as never);
    jest.mocked(logEntryRepo.findLogEntriesPaginated).mockResolvedValueOnce({
      items: [sampleEntry],
      pageInfo: { limit: 25, nextCursor: 'next-c', hasNextPage: true },
    });

    const result = await listLogFileEntriesService(ownerId, fileId, { limit: 25 });
    expect(result.pageInfo).toEqual({ limit: 25, nextCursor: 'next-c', hasNextPage: true });
    expect(logEntryRepo.findLogEntriesPaginated).toHaveBeenCalledWith(
      expect.objectContaining({
        ownerId,
        logFileId: fileId,
        limit: 25,
        sortBy: LogEntrySortField.LINE_NUMBER,
        sortOrder: SortDirection.ASC,
      }),
    );
  });
});
