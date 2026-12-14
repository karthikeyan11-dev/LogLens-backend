import { Types } from 'mongoose';

import { LogFileSortField, ProcessingStatus, SortDirection } from '../../src/constants/log';
import { LogFileModel } from '../../src/model/logFile.model';
import {
  aggregateWorkspaceSeveritySummary,
  createLogFile,
  deleteLogFileForOwner,
  findDistinctLoggersForOwner,
  findLogFileByIdForOwner,
  findLogFilesPaginated,
  markLogFileCompleted,
  markLogFileFailed,
  markLogFileProcessing,
} from '../../src/repo/logFile.repo';
import { encodeCursor } from '../../src/utils/pagination';

describe('logFile.repo', () => {
  it('creates, completes, and marks log files as failed', async () => {
    const fileId = new Types.ObjectId();
    const ownerId = new Types.ObjectId();
    const record = {
      _id: fileId,
      ownerId,
      originalFilename: 'app.log',
      mimeType: 'text/plain',
      fileSizeBytes: 120,
      processingStatus: ProcessingStatus.PROCESSING,
      processingError: null,
      totalLineCount: 0,
      parsedEntryCount: 0,
      malformedLineCount: 0,
      severityCounts: { error: 0, warn: 0, info: 0, debug: 0, trace: 0, fatal: 0, unknown: 0 },
      loggers: ['app'],
      earliestTimestamp: null,
      latestTimestamp: null,
      processedAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    jest.spyOn(LogFileModel, 'create').mockResolvedValueOnce({
      toObject: () => record,
    } as never);

    const created = await createLogFile({
      ownerId: ownerId.toString(),
      originalFilename: 'app.log',
      mimeType: 'text/plain',
      fileSizeBytes: 120,
    });
    expect(created._id).toEqual(fileId);

    const execComplete = jest.fn().mockResolvedValueOnce(record);
    const leanComplete = jest.fn().mockReturnValue({ exec: execComplete });
    jest.spyOn(LogFileModel, 'findByIdAndUpdate').mockReturnValueOnce({
      lean: leanComplete,
    } as never);

    const completed = await markLogFileCompleted(fileId.toString(), {
      processingStatus: ProcessingStatus.COMPLETED,
      totalLineCount: 1,
      parsedEntryCount: 1,
      malformedLineCount: 0,
      severityCounts: record.severityCounts,
      loggers: ['app'],
      earliestTimestamp: null,
      latestTimestamp: null,
      processedAt: new Date(),
    });
    expect(completed?._id).toEqual(fileId);

    const execNull = jest.fn().mockResolvedValueOnce(null);
    jest.spyOn(LogFileModel, 'findByIdAndUpdate').mockReturnValueOnce({
      lean: jest.fn().mockReturnValue({ exec: execNull }),
    } as never);
    expect(
      await markLogFileCompleted(fileId.toString(), {
        processingStatus: ProcessingStatus.COMPLETED,
        totalLineCount: 0,
        parsedEntryCount: 0,
        malformedLineCount: 0,
        severityCounts: record.severityCounts,
        loggers: [],
        earliestTimestamp: null,
        latestTimestamp: null,
        processedAt: new Date(),
      }),
    ).toBeNull();

    const execFail = jest.fn().mockResolvedValueOnce(null);
    jest.spyOn(LogFileModel, 'findByIdAndUpdate').mockReturnValueOnce({
      exec: execFail,
    } as never);
    await markLogFileFailed(fileId.toString(), 'boom');
    expect(execFail).toHaveBeenCalled();

    const execProcessing = jest.fn().mockResolvedValueOnce(null);
    jest.spyOn(LogFileModel, 'findByIdAndUpdate').mockReturnValueOnce({
      exec: execProcessing,
    } as never);
    await markLogFileProcessing(fileId.toString());
    expect(execProcessing).toHaveBeenCalled();
  });

  it('finds paginated log files with filters, cursor, and ownership lookups', async () => {
    const ownerId = new Types.ObjectId();
    const id1 = new Types.ObjectId();
    const id2 = new Types.ObjectId();
    const now = new Date('2026-12-13T10:00:00.000Z');
    const doc1 = {
      _id: id1,
      ownerId,
      originalFilename: 'app.log',
      mimeType: 'text/plain',
      fileSizeBytes: 100,
      processingStatus: ProcessingStatus.COMPLETED,
      processingError: null,
      totalLineCount: 1,
      parsedEntryCount: 1,
      malformedLineCount: 0,
      severityCounts: { error: 0, warn: 0, info: 1, debug: 0, trace: 0, fatal: 0, unknown: 0 },
      earliestTimestamp: now,
      latestTimestamp: now,
      processedAt: now,
      createdAt: now,
      updatedAt: now,
    };
    const doc2 = { ...doc1, _id: id2, originalFilename: 'b.log' };

    const execFind = jest.fn().mockResolvedValueOnce([doc1, doc2]);
    jest.spyOn(LogFileModel, 'find').mockReturnValueOnce({
      sort: jest.fn().mockReturnValue({
        limit: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({ exec: execFind }),
        }),
      }),
    } as never);

    const page1 = await findLogFilesPaginated({
      ownerId: ownerId.toString(),
      limit: 1,
      status: ProcessingStatus.COMPLETED,
      search: 'app',
      fromDate: '2026-12-01T00:00:00Z',
      toDate: '2026-12-14T00:00:00Z',
      sortBy: LogFileSortField.CREATED_AT,
      sortOrder: SortDirection.DESC,
    });
    expect(page1.items).toHaveLength(1);
    expect(page1.pageInfo.hasNextPage).toBe(true);
    expect(page1.pageInfo.nextCursor).toBeTruthy();

    const execFind2 = jest.fn().mockResolvedValueOnce([doc2, doc1]);
    jest.spyOn(LogFileModel, 'find').mockReturnValueOnce({
      sort: jest.fn().mockReturnValue({
        limit: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({ exec: execFind2 }),
        }),
      }),
    } as never);

    const cursor = encodeCursor({
      sortBy: LogFileSortField.ORIGINAL_FILENAME,
      sortOrder: SortDirection.ASC,
      sortValue: 'app.log',
      id: id1.toString(),
    });
    const page2 = await findLogFilesPaginated({
      ownerId: ownerId.toString(),
      limit: 1,
      cursor,
      sortBy: LogFileSortField.ORIGINAL_FILENAME,
      sortOrder: SortDirection.ASC,
    });
    expect(page2.items).toHaveLength(1);
    expect(page2.pageInfo.hasNextPage).toBe(true);
    expect(page2.pageInfo.nextCursor).toBeTruthy();

    jest.spyOn(LogFileModel, 'find').mockReturnValueOnce({
      sort: jest.fn().mockReturnValue({
        limit: jest.fn().mockReturnValue({
          lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValueOnce([doc2]) }),
        }),
      }),
    } as never);
    const page3 = await findLogFilesPaginated({
      ownerId: ownerId.toString(),
      limit: 5,
      sortBy: LogFileSortField.CREATED_AT,
      sortOrder: SortDirection.DESC,
    });
    expect(page3.pageInfo.hasNextPage).toBe(false);
    expect(page3.pageInfo.nextCursor).toBeNull();

    jest.spyOn(LogFileModel, 'findOne').mockReturnValueOnce({
      lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValueOnce(doc1) }),
    } as never);
    expect(await findLogFileByIdForOwner(id1.toString(), ownerId.toString())).toEqual(doc1);

    jest.spyOn(LogFileModel, 'findOne').mockReturnValueOnce({
      lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValueOnce(null) }),
    } as never);
    expect(await findLogFileByIdForOwner(id1.toString(), ownerId.toString())).toBeNull();

    jest.spyOn(LogFileModel, 'findOneAndDelete').mockReturnValueOnce({
      lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValueOnce(doc1) }),
    } as never);
    expect(await deleteLogFileForOwner(id1.toString(), ownerId.toString())).toEqual(doc1);

    jest.spyOn(LogFileModel, 'findOneAndDelete').mockReturnValueOnce({
      lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValueOnce(null) }),
    } as never);
    expect(await deleteLogFileForOwner(id1.toString(), ownerId.toString())).toBeNull();
  });

  it('finds distinct sorted loggers with pagination and search across owner files and by fileId', async () => {
    const ownerId = new Types.ObjectId();
    const fileId = new Types.ObjectId();

    jest.spyOn(LogFileModel, 'aggregate').mockReturnValueOnce({
      exec: jest.fn().mockResolvedValueOnce([
        {
          items: [{ _id: 'auth' }, { _id: 'cache' }],
          totalCount: [{ count: 3 }],
        },
      ]),
    } as never);

    expect(
      await findDistinctLoggersForOwner({
        ownerId: ownerId.toString(),
        page: 1,
        limit: 2,
      }),
    ).toEqual({
      loggers: ['auth', 'cache'],
      total: 3,
    });

    jest.spyOn(LogFileModel, 'findOne').mockReturnValueOnce({
      lean: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValueOnce({ _id: fileId }),
      }),
    } as never);
    jest.spyOn(LogFileModel, 'aggregate').mockReturnValueOnce({
      exec: jest.fn().mockResolvedValueOnce([
        {
          items: [{ _id: 'nginx' }],
          totalCount: [{ count: 1 }],
        },
      ]),
    } as never);

    expect(
      await findDistinctLoggersForOwner({
        ownerId: ownerId.toString(),
        fileId: fileId.toString(),
        search: 'ngi',
        page: 1,
        limit: 15,
      }),
    ).toEqual({
      loggers: ['nginx'],
      total: 1,
    });

    jest.spyOn(LogFileModel, 'aggregate').mockReturnValueOnce({
      exec: jest.fn().mockResolvedValueOnce([]),
    } as never);

    expect(
      await findDistinctLoggersForOwner({
        ownerId: ownerId.toString(),
        page: 2,
        limit: 15,
      }),
    ).toEqual({
      loggers: [],
      total: 0,
    });

    jest.spyOn(LogFileModel, 'findOne').mockReturnValueOnce({
      lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValueOnce(null) }),
    } as never);

    expect(
      await findDistinctLoggersForOwner({
        ownerId: ownerId.toString(),
        fileId: fileId.toString(),
        page: 1,
        limit: 15,
      }),
    ).toBeNull();
  });

  it('aggregates workspace severity summary with and without files', async () => {
    const ownerId = new Types.ObjectId().toString();
    const earliest = new Date('2026-12-13T10:00:00.000Z');
    const latest = new Date('2026-12-14T10:00:00.000Z');

    jest.spyOn(LogFileModel, 'aggregate').mockReturnValueOnce({
      exec: jest.fn().mockResolvedValueOnce([
        {
          error: 3,
          warn: 2,
          info: 10,
          debug: 1,
          trace: 0,
          fatal: 1,
          unknown: 2,
          totalParsedEntries: 17,
          malformedLineCount: 2,
          earliestTimestamp: earliest,
          latestTimestamp: latest,
        },
      ]),
    } as never);

    expect(await aggregateWorkspaceSeveritySummary(ownerId)).toEqual({
      severityCounts: {
        error: 3,
        warn: 2,
        info: 10,
        debug: 1,
        trace: 0,
        fatal: 1,
        unknown: 2,
      },
      totalParsedEntries: 17,
      malformedLineCount: 2,
      earliestTimestamp: earliest,
      latestTimestamp: latest,
    });

    jest.spyOn(LogFileModel, 'aggregate').mockReturnValueOnce({
      exec: jest.fn().mockResolvedValueOnce([]),
    } as never);

    expect(await aggregateWorkspaceSeveritySummary(ownerId)).toEqual({
      severityCounts: {
        error: 0,
        warn: 0,
        info: 0,
        debug: 0,
        trace: 0,
        fatal: 0,
        unknown: 0,
      },
      totalParsedEntries: 0,
      malformedLineCount: 0,
      earliestTimestamp: null,
      latestTimestamp: null,
    });
  });
});
