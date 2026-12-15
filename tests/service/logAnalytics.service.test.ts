import { Types } from 'mongoose';

import {
  ErrorGroupSortField,
  LogSeverity,
  ProcessingStatus,
  TimelineGranularity,
} from '../../src/constants/log';
import * as errorGroupRepo from '../../src/repo/errorGroup.repo';
import * as logEntryRepo from '../../src/repo/logEntry.repo';
import * as logFileRepo from '../../src/repo/logFile.repo';
import {
  exportLogFileCsvService,
  getFileAnalyticsService,
  getWorkspaceAnalyticsService,
  listFileErrorGroupsService,
} from '../../src/service/logAnalytics.service';

jest.mock('../../src/repo/errorGroup.repo');
jest.mock('../../src/repo/logEntry.repo');
jest.mock('../../src/repo/logFile.repo');

describe('logAnalytics.service', () => {
  const ownerId = new Types.ObjectId().toString();
  const fileId = new Types.ObjectId().toString();
  const now = new Date('2026-12-14T10:00:00.000Z');

  const sampleFile: logFileRepo.LogFileRecord = {
    _id: new Types.ObjectId(fileId),
    ownerId: new Types.ObjectId(ownerId),
    originalFilename: 'prod-api.log',
    mimeType: 'text/plain',
    fileSizeBytes: 2048,
    processingStatus: ProcessingStatus.COMPLETED_WITH_ERRORS,
    processingError: null,
    totalLineCount: 10,
    parsedEntryCount: 8,
    malformedLineCount: 2,
    severityCounts: {
      fatal: 1,
      error: 2,
      warn: 1,
      info: 3,
      debug: 1,
      trace: 0,
      unknown: 0,
    },
    loggers: ['nginx'],
    earliestTimestamp: new Date('2026-12-10T00:00:00.000Z'),
    latestTimestamp: new Date('2026-12-14T10:00:00.000Z'),
    processedAt: now,
    createdAt: now,
    updatedAt: now,
  };

  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('computes workspace and file analytics with auto and explicit granularity', async () => {
    jest.mocked(logFileRepo.aggregateWorkspaceSeveritySummary).mockResolvedValueOnce({
      severityCounts: sampleFile.severityCounts,
      totalParsedEntries: 8,
      malformedLineCount: 2,
      earliestTimestamp: sampleFile.earliestTimestamp,
      latestTimestamp: sampleFile.latestTimestamp,
    });
    jest.mocked(logEntryRepo.aggregateTimelineBuckets).mockResolvedValueOnce({
      buckets: [{ _id: now, total: 8, error: 3, warn: 1, info: 3, other: 1 }],
      untimestampedCount: 0,
    });

    const wsAnalytics = await getWorkspaceAnalyticsService(ownerId);
    expect(wsAnalytics.granularity).toBe(TimelineGranularity.DAY);
    expect(wsAnalytics.timeline).toHaveLength(1);

    jest.mocked(logFileRepo.findLogFileByIdForOwner).mockResolvedValueOnce(null);
    await expect(getFileAnalyticsService(ownerId, fileId)).rejects.toThrow('Log file not found');

    jest.mocked(logFileRepo.findLogFileByIdForOwner).mockResolvedValueOnce(sampleFile);
    jest.mocked(logEntryRepo.aggregateTimelineBuckets).mockResolvedValueOnce({
      buckets: [{ _id: now, total: 4, error: 2, warn: 1, info: 1, other: 0 }],
      untimestampedCount: 2,
    });

    const fileAnalytics = await getFileAnalyticsService(ownerId, fileId, TimelineGranularity.HOUR);
    expect(fileAnalytics.granularity).toBe(TimelineGranularity.HOUR);
    expect(fileAnalytics.untimestampedCount).toBe(2);
  });

  it('lists paginated error groups for an owned file and enforces ownership', async () => {
    jest.mocked(logFileRepo.findLogFileByIdForOwner).mockResolvedValueOnce(null);
    await expect(listFileErrorGroupsService(ownerId, fileId)).rejects.toThrow('Log file not found');

    jest.mocked(logFileRepo.findLogFileByIdForOwner).mockResolvedValueOnce(sampleFile);
    jest.mocked(errorGroupRepo.findErrorGroupsByFilePaginated).mockResolvedValueOnce({
      items: [
        {
          _id: new Types.ObjectId(),
          logFileId: new Types.ObjectId(fileId),
          ownerId: new Types.ObjectId(ownerId),
          fingerprint: 'fp-1',
          normalizedMessage: 'Timeout on <ip>',
          sampleRawMessage: 'Timeout on 10.0.0.1',
          severity: LogSeverity.ERROR,
          occurrenceCount: 5,
          firstSeenAt: now,
          lastSeenAt: now,
          createdAt: now,
          updatedAt: now,
        },
      ],
      total: 15,
    });

    const res = await listFileErrorGroupsService(ownerId, fileId, {
      severity: LogSeverity.ERROR,
      sortBy: ErrorGroupSortField.OCCURRENCE_COUNT,
      page: 1,
      limit: 10,
    });
    expect(res.hasMore).toBe(true);
    expect(res.items).toHaveLength(1);

    jest.mocked(logFileRepo.findLogFileByIdForOwner).mockResolvedValueOnce(sampleFile);
    jest.mocked(errorGroupRepo.findErrorGroupsByFilePaginated).mockResolvedValueOnce({
      items: [],
      total: 0,
    });
    const defaultRes = await listFileErrorGroupsService(ownerId, fileId);
    expect(defaultRes).toEqual({ items: [], page: 1, limit: 10, total: 0, hasMore: false });
  });

  it('exports structured, formula-safe CSV investigation reports and handles empty files', async () => {
    jest.mocked(logFileRepo.findLogFileByIdForOwner).mockResolvedValueOnce(null);
    await expect(exportLogFileCsvService(ownerId, fileId)).rejects.toThrow('Log file not found');

    jest.mocked(logFileRepo.findLogFileByIdForOwner).mockResolvedValueOnce(sampleFile);
    jest.mocked(errorGroupRepo.findAllErrorGroupsByFile).mockResolvedValueOnce([
      {
        _id: new Types.ObjectId(),
        logFileId: new Types.ObjectId(fileId),
        ownerId: new Types.ObjectId(ownerId),
        fingerprint: 'fp-1',
        normalizedMessage: '=CMD() injection',
        sampleRawMessage: '=CMD() injection',
        severity: LogSeverity.ERROR,
        occurrenceCount: 2,
        firstSeenAt: now,
        lastSeenAt: now,
        createdAt: now,
        updatedAt: now,
      },
    ]);
    jest.mocked(logEntryRepo.aggregateTimelineBuckets).mockResolvedValueOnce({
      buckets: [{ _id: now, total: 8, error: 3, warn: 1, info: 3, other: 1 }],
      untimestampedCount: 0,
    });
    jest.mocked(logEntryRepo.findMalformedEntriesByFile).mockResolvedValueOnce([
      {
        _id: new Types.ObjectId(),
        logFileId: new Types.ObjectId(fileId),
        ownerId: new Types.ObjectId(ownerId),
        lineNumber: 9,
        endLineNumber: 9,
        timestamp: null,
        severity: LogSeverity.UNKNOWN,
        rawSeverity: null,
        message: '@bad',
        rawContent: '@bad',
        logger: null,
        thread: null,
        normalizedMessage: null,
        fingerprint: null,
        isMalformed: true,
        parseErrorReason: 'Unrecognized log line format',
        createdAt: now,
      },
    ]);

    const csvResult = await exportLogFileCsvService(ownerId, fileId);
    expect(csvResult.filename).toBe('prod-api-investigation-report.csv');
    expect(csvResult.csvContent).toContain('[FILE SUMMARY]');
    expect(csvResult.csvContent).toContain('[SEVERITY DISTRIBUTION]');
    expect(csvResult.csvContent).toContain("'=CMD() injection");
    expect(csvResult.csvContent).toContain("'@bad");

    // Zero-event file covers formatPercentage(0, 0) and HOUR fallback
    jest.mocked(logFileRepo.findLogFileByIdForOwner).mockResolvedValueOnce({
      ...sampleFile,
      parsedEntryCount: 0,
      malformedLineCount: 0,
      severityCounts: {
        fatal: 0,
        error: 0,
        warn: 0,
        info: 0,
        debug: 0,
        trace: 0,
        unknown: 0,
      },
      earliestTimestamp: null,
      latestTimestamp: null,
    });
    jest.mocked(errorGroupRepo.findAllErrorGroupsByFile).mockResolvedValueOnce([]);
    jest.mocked(logEntryRepo.aggregateTimelineBuckets).mockResolvedValueOnce({
      buckets: [],
      untimestampedCount: 0,
    });
    jest.mocked(logEntryRepo.findMalformedEntriesByFile).mockResolvedValueOnce([]);

    const emptyCsv = await exportLogFileCsvService(ownerId, fileId);
    expect(emptyCsv.csvContent).toContain('0.00%');
  });
});
