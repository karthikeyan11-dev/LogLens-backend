import { Types } from 'mongoose';

import {
  LogEntrySortField,
  LogSeverity,
  SortDirection,
  TimelineGranularity,
} from '../../src/constants/log';
import {
  aggregateTimelineBuckets,
  deleteLogEntriesByFileId,
  findLogEntriesPaginated,
  findMalformedEntriesByFile,
  insertLogEntriesBatch,
  type LogEntryRecord,
} from '../../src/repo/logEntry.repo';
import type { ParsedLogEntryInput } from '../../src/service/logParser.service';
import { encodeCursor } from '../../src/utils/pagination';

const mockLogEntryModel = {
  insertMany: jest.fn(),
  find: jest.fn(),
  deleteMany: jest.fn(),
  aggregate: jest.fn(),
  countDocuments: jest.fn(),
};

jest.mock('../../src/model/logEntry.model', () => ({
  get LogEntryModel() {
    return mockLogEntryModel;
  },
}));

describe('logEntry.repo', () => {
  const sampleEntry: ParsedLogEntryInput = {
    lineNumber: 1,
    endLineNumber: 1,
    timestamp: null,
    severity: LogSeverity.INFO,
    rawSeverity: 'INFO',
    message: 'Started',
    rawContent: 'INFO Started',
    logger: null,
    thread: null,
    normalizedMessage: null,
    fingerprint: null,
    isMalformed: false,
    parseErrorReason: null,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('skips insertMany for empty arrays and batches non-empty entries', async () => {
    mockLogEntryModel.insertMany.mockResolvedValue([]);

    await insertLogEntriesBatch('file-1', 'owner-1', []);
    expect(mockLogEntryModel.insertMany).not.toHaveBeenCalled();

    await insertLogEntriesBatch('file-1', 'owner-1', [sampleEntry, sampleEntry, sampleEntry], 2);
    expect(mockLogEntryModel.insertMany).toHaveBeenCalledTimes(2);
    expect(mockLogEntryModel.insertMany).toHaveBeenNthCalledWith(
      1,
      expect.arrayContaining([
        expect.objectContaining({ logFileId: 'file-1', ownerId: 'owner-1' }),
      ]),
      { ordered: false },
    );
  });

  it('queries paginated entries with filters, $text search, cursor, and deletes by file', async () => {
    const ownerId = new Types.ObjectId();
    const logFileId = new Types.ObjectId();
    const now = new Date('2026-12-13T10:00:00.000Z');
    const row1: LogEntryRecord = {
      _id: new Types.ObjectId(),
      logFileId,
      ownerId,
      lineNumber: 1,
      endLineNumber: 1,
      timestamp: now,
      severity: LogSeverity.ERROR,
      rawSeverity: 'ERROR',
      message: 'DB timeout',
      rawContent: 'ERROR DB timeout',
      logger: 'db',
      thread: null,
      normalizedMessage: 'DB timeout',
      fingerprint: 'fp1',
      isMalformed: false,
      parseErrorReason: null,
      createdAt: now,
    };
    const row2: LogEntryRecord = {
      ...row1,
      _id: new Types.ObjectId(),
      lineNumber: 2,
      timestamp: null,
    };

    mockLogEntryModel.find.mockReturnValueOnce({
      sort: jest.fn().mockReturnValue({
        limit: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValueOnce([row1, row2]) }),
        }),
      }),
    });

    const page1 = await findLogEntriesPaginated({
      ownerId: ownerId.toString(),
      logFileId: logFileId.toString(),
      limit: 1,
      search: 'timeout',
      severity: LogSeverity.ERROR,
      isMalformed: false,
      logger: 'db',
      fingerprint: 'fp1',
      fromDate: '2026-12-01T00:00:00Z',
      toDate: '2026-12-14T00:00:00Z',
      sortBy: LogEntrySortField.TIMESTAMP,
      sortOrder: SortDirection.DESC,
    });
    expect(page1.items).toHaveLength(1);
    expect(page1.pageInfo.hasNextPage).toBe(true);
    expect(page1.pageInfo.nextCursor).toBeTruthy();

    mockLogEntryModel.find.mockReturnValueOnce({
      sort: jest.fn().mockReturnValue({
        limit: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValueOnce([row2, row1]) }),
        }),
      }),
    });

    const cursor = encodeCursor({
      sortBy: LogEntrySortField.LINE_NUMBER,
      sortOrder: SortDirection.ASC,
      sortValue: 1,
      id: row1._id.toString(),
    });
    const page2 = await findLogEntriesPaginated({
      ownerId: ownerId.toString(),
      limit: 1,
      cursor,
      sortBy: LogEntrySortField.LINE_NUMBER,
      sortOrder: SortDirection.ASC,
    });
    expect(page2.items).toHaveLength(1);
    expect(page2.pageInfo.hasNextPage).toBe(true);
    expect(page2.pageInfo.nextCursor).toBeTruthy();

    mockLogEntryModel.find.mockReturnValueOnce({
      sort: jest.fn().mockReturnValue({
        limit: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValueOnce([row2]) }),
        }),
      }),
    });
    const page3 = await findLogEntriesPaginated({
      ownerId: ownerId.toString(),
      limit: 5,
      sortBy: LogEntrySortField.TIMESTAMP,
      sortOrder: SortDirection.DESC,
    });
    expect(page3.pageInfo.hasNextPage).toBe(false);
    expect(page3.pageInfo.nextCursor).toBeNull();

    const execDelete = jest.fn().mockResolvedValueOnce({ deletedCount: 2 });
    mockLogEntryModel.deleteMany.mockReturnValueOnce({ exec: execDelete });
    await deleteLogEntriesByFileId(logFileId.toString(), ownerId.toString());
    expect(execDelete).toHaveBeenCalled();
  });

  it('aggregates timeline buckets and fetches malformed entries for a file', async () => {
    const ownerId = new Types.ObjectId().toString();
    const fileId = new Types.ObjectId().toString();
    const bucketDate = new Date('2026-12-14T10:00:00.000Z');

    mockLogEntryModel.aggregate.mockReturnValueOnce({
      exec: jest
        .fn()
        .mockResolvedValueOnce([
          { _id: bucketDate, total: 5, error: 2, warn: 1, info: 2, other: 0 },
        ]),
    });
    mockLogEntryModel.countDocuments.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValueOnce(1),
    });

    expect(await aggregateTimelineBuckets(ownerId, TimelineGranularity.HOUR, fileId)).toEqual({
      buckets: [{ _id: bucketDate, total: 5, error: 2, warn: 1, info: 2, other: 0 }],
      untimestampedCount: 1,
    });

    mockLogEntryModel.aggregate.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValueOnce([]),
    });
    mockLogEntryModel.countDocuments.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValueOnce(0),
    });
    expect(await aggregateTimelineBuckets(ownerId, TimelineGranularity.DAY)).toEqual({
      buckets: [],
      untimestampedCount: 0,
    });

    mockLogEntryModel.find.mockReturnValueOnce({
      sort: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValueOnce([]) }),
      }),
    });
    expect(await findMalformedEntriesByFile(fileId, ownerId)).toEqual([]);
  });
});
