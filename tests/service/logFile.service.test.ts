import { Types } from 'mongoose';

import { ProcessingStatus } from '../../src/constants/log';
import { UserRole } from '../../src/constants/roles';
import * as errorGroupRepo from '../../src/repo/errorGroup.repo';
import * as logEntryRepo from '../../src/repo/logEntry.repo';
import * as logFileRepo from '../../src/repo/logFile.repo';
import * as userRepo from '../../src/repo/user.repo';
import * as emailService from '../../src/service/email.service';
import {
  deleteLogFileService,
  getLogFileByIdService,
  listLogFilesService,
  processQueuedLogFileService,
  uploadLogFileAsyncService,
} from '../../src/service/logFile.service';
import * as storageModule from '../../src/storage';

jest.mock('../../src/repo/errorGroup.repo');
jest.mock('../../src/repo/logFile.repo');
jest.mock('../../src/repo/logEntry.repo');
jest.mock('../../src/repo/user.repo');
jest.mock('../../src/service/email.service');

const addMock = jest.fn().mockResolvedValue(undefined);

jest.mock('../../src/queue/logProcessing.queue', () => ({
  getLogProcessingQueue: () => ({ add: addMock }),
}));

describe('logFile.service', () => {
  const ownerId = new Types.ObjectId().toString();
  const fileId = new Types.ObjectId();
  const now = new Date('2026-12-13T10:00:00.000Z');

  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('validates missing, empty, unsupported extension, binary, and whitespace-only files', async () => {
    await expect(uploadLogFileAsyncService({ ownerId, file: undefined })).rejects.toThrow(
      'A log file is required',
    );

    await expect(
      uploadLogFileAsyncService({
        ownerId,
        file: { originalname: '   ', mimetype: 'text/plain', size: 10, buffer: Buffer.from('x') },
      }),
    ).rejects.toThrow('Uploaded file must have a valid filename');

    await expect(
      uploadLogFileAsyncService({
        ownerId,
        file: {
          originalname: 'image.png',
          mimetype: 'image/png',
          size: 10,
          buffer: Buffer.from('x'),
        },
      }),
    ).rejects.toThrow('Only .log and .txt files are supported');

    await expect(
      uploadLogFileAsyncService({
        ownerId,
        file: {
          originalname: 'empty.log',
          mimetype: 'text/plain',
          size: 0,
          buffer: Buffer.alloc(0),
        },
      }),
    ).rejects.toThrow('Uploaded log file cannot be empty');

    await expect(
      uploadLogFileAsyncService({
        ownerId,
        file: {
          originalname: 'bad.log',
          mimetype: 'text/plain',
          size: 4,
          buffer: Buffer.from([0x61, 0x00, 0x62, 0x63]),
        },
      }),
    ).rejects.toThrow('Binary files are not supported');

    await expect(
      uploadLogFileAsyncService({
        ownerId,
        file: {
          originalname: 'blank.txt',
          mimetype: 'text/plain',
          size: 3,
          buffer: Buffer.from('   '),
        },
      }),
    ).rejects.toThrow('Uploaded log file cannot be empty or whitespace-only');
  });

  it('uploads file to storage, enqueues BullMQ job, and cleans up on enqueue failure', async () => {
    const content = '2026-12-13T10:00:00Z INFO [App] Ready';
    const pendingRecord: logFileRepo.LogFileRecord = {
      _id: fileId,
      ownerId: new Types.ObjectId(ownerId),
      originalFilename: 'app.log',
      mimeType: 'text/plain',
      fileSizeBytes: content.length,
      processingStatus: ProcessingStatus.PENDING,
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
    };

    const storageMock = {
      buildPath: jest.fn().mockReturnValue(`logs/${fileId.toString()}-app.log`),
      uploadObject: jest.fn().mockResolvedValue(undefined),
      downloadObject: jest.fn(),
      objectExists: jest.fn(),
      deleteObject: jest.fn().mockResolvedValue(undefined),
    };
    jest.spyOn(storageModule, 'getStorageProvider').mockReturnValue(storageMock);
    jest.mocked(logFileRepo.createLogFile).mockResolvedValueOnce(pendingRecord);

    const dto = await uploadLogFileAsyncService({
      ownerId,
      file: {
        originalname: '../logs/app.log',
        mimetype: '',
        size: content.length,
        buffer: Buffer.from(content),
      },
    });
    expect(dto.id).toBe(fileId.toString());
    expect(dto.processingStatus).toBe(ProcessingStatus.PENDING);
    expect(storageMock.uploadObject).toHaveBeenCalledWith(
      `logs/${fileId.toString()}-app.log`,
      expect.any(Buffer),
      'text/plain',
    );
    expect(addMock).toHaveBeenCalledWith('process', {
      logFileId: fileId.toString(),
      ownerId,
      storagePath: `logs/${fileId.toString()}-app.log`,
      originalFilename: 'app.log',
    });

    jest.mocked(logFileRepo.createLogFile).mockResolvedValueOnce(pendingRecord);
    addMock.mockRejectedValueOnce(new Error('queue down'));
    storageMock.deleteObject.mockRejectedValueOnce(new Error('ignore cleanup error'));
    jest.mocked(logFileRepo.markLogFileFailed).mockResolvedValueOnce();
    await expect(
      uploadLogFileAsyncService({
        ownerId,
        file: {
          originalname: 'app.log',
          mimetype: 'text/plain',
          size: content.length,
          buffer: Buffer.from(content),
        },
      }),
    ).rejects.toThrow('queue down');
    expect(logFileRepo.markLogFileFailed).toHaveBeenCalledWith(fileId.toString(), 'queue down');

    jest.mocked(logFileRepo.createLogFile).mockResolvedValueOnce(pendingRecord);
    addMock.mockRejectedValueOnce('non-error-throw');
    jest.mocked(logFileRepo.markLogFileFailed).mockResolvedValueOnce();
    await expect(
      uploadLogFileAsyncService({
        ownerId,
        file: {
          originalname: 'app.log',
          mimetype: 'text/plain',
          size: content.length,
          buffer: Buffer.from(content),
        },
      }),
    ).rejects.toBe('non-error-throw');
    expect(logFileRepo.markLogFileFailed).toHaveBeenCalledWith(
      fileId.toString(),
      'Failed to queue log file',
    );
  });

  it('processes queued log file, persists grouped errors, and notifies owner on completion and failure', async () => {
    const content = [
      '2026-12-13T10:00:00Z INFO [App] Ready',
      '2026-12-13T10:05:00Z ERROR [Billing] Connection to 10.0.0.1 failed',
      '2026-12-13T10:02:00Z ERROR [Billing] Connection to 10.0.0.2 failed',
      '2026-12-13T10:08:00Z ERROR [Billing] Connection to 10.0.0.3 failed',
      '2026-12-13T10:03:00Z ERROR [Billing] Connection to 10.0.0.4 failed',
    ].join('\n');
    const completedRecord: logFileRepo.LogFileRecord = {
      _id: fileId,
      ownerId: new Types.ObjectId(ownerId),
      originalFilename: 'app.log',
      mimeType: 'text/plain',
      fileSizeBytes: content.length,
      processingStatus: ProcessingStatus.COMPLETED,
      processingError: null,
      totalLineCount: 1,
      parsedEntryCount: 1,
      malformedLineCount: 0,
      severityCounts: { error: 0, warn: 0, info: 1, debug: 0, trace: 0, fatal: 0, unknown: 0 },
      loggers: ['App'],
      earliestTimestamp: now,
      latestTimestamp: now,
      processedAt: now,
      createdAt: now,
      updatedAt: now,
    };

    const storageMock = {
      buildPath: jest.fn(),
      uploadObject: jest.fn(),
      downloadObject: jest.fn().mockResolvedValue(Buffer.from(content)),
      objectExists: jest.fn(),
      deleteObject: jest.fn().mockResolvedValue(undefined),
    };
    jest.spyOn(storageModule, 'getStorageProvider').mockReturnValue(storageMock);
    jest.mocked(logFileRepo.markLogFileProcessing).mockResolvedValue();
    jest.mocked(logEntryRepo.insertLogEntriesBatch).mockResolvedValue();
    jest.mocked(errorGroupRepo.replaceErrorGroupsForFile).mockResolvedValue();
    jest.mocked(logFileRepo.markLogFileCompleted).mockResolvedValueOnce(completedRecord);
    jest.mocked(userRepo.findUserById).mockResolvedValueOnce({
      _id: new Types.ObjectId(ownerId),
      email: 'dev@loglens.dev',
      name: 'Dev User',
      role: UserRole.USER,
      isActive: true,
      deactivatedAt: null,
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now,
    });
    jest.mocked(emailService.enqueueLogProcessedEmail).mockResolvedValue();

    const jobData = {
      logFileId: fileId.toString(),
      ownerId,
      storagePath: 'logs/f1-app.log',
      originalFilename: 'app.log',
    };

    await processQueuedLogFileService(jobData);
    expect(logFileRepo.markLogFileProcessing).toHaveBeenCalledWith(fileId.toString());
    expect(errorGroupRepo.replaceErrorGroupsForFile).toHaveBeenCalledWith(
      fileId.toString(),
      ownerId,
      [
        expect.objectContaining({
          occurrenceCount: 4,
          normalizedMessage: 'Connection to <ip> failed',
          firstSeenAt: new Date('2026-12-13T10:02:00.000Z'),
          lastSeenAt: new Date('2026-12-13T10:08:00.000Z'),
        }),
      ],
    );
    expect(emailService.enqueueLogProcessedEmail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: 'dev@loglens.dev',
        status: ProcessingStatus.COMPLETED,
      }),
    );

    // Owner missing on completion still succeeds cleanly
    storageMock.deleteObject.mockRejectedValueOnce(new Error('ignore cleanup'));
    jest.mocked(logFileRepo.markLogFileCompleted).mockResolvedValueOnce(completedRecord);
    jest.mocked(userRepo.findUserById).mockResolvedValueOnce(null);
    await processQueuedLogFileService(jobData);

    // Finalization returning null marks FAILED and notifies owner if found
    jest.mocked(logFileRepo.markLogFileCompleted).mockResolvedValueOnce(null);
    jest.mocked(logFileRepo.markLogFileFailed).mockResolvedValueOnce();
    jest.mocked(userRepo.findUserById).mockResolvedValueOnce({
      _id: new Types.ObjectId(ownerId),
      email: 'dev@loglens.dev',
      name: 'Dev User',
      role: UserRole.USER,
      isActive: true,
      deactivatedAt: null,
      lastLoginAt: null,
      createdAt: now,
      updatedAt: now,
    });
    await expect(processQueuedLogFileService(jobData)).rejects.toThrow(
      'Failed to finalize queued log file',
    );
    expect(emailService.enqueueLogProcessedEmail).toHaveBeenLastCalledWith(
      expect.objectContaining({
        status: ProcessingStatus.FAILED,
        errorMessage: 'Failed to finalize queued log file',
      }),
    );

    // Non-final retry suppresses FAILED notification email
    jest.mocked(emailService.enqueueLogProcessedEmail).mockClear();
    storageMock.downloadObject.mockRejectedValueOnce(new Error('transient error'));
    jest.mocked(logFileRepo.markLogFileFailed).mockResolvedValueOnce();
    await expect(processQueuedLogFileService(jobData, false)).rejects.toThrow('transient error');
    expect(emailService.enqueueLogProcessedEmail).not.toHaveBeenCalled();

    // Non-Error throw and missing owner on failure
    storageMock.downloadObject.mockRejectedValueOnce('raw-failure');
    jest.mocked(logFileRepo.markLogFileFailed).mockResolvedValueOnce();
    jest.mocked(userRepo.findUserById).mockResolvedValueOnce(null);
    await expect(processQueuedLogFileService(jobData)).rejects.toBe('raw-failure');
    expect(logFileRepo.markLogFileFailed).toHaveBeenLastCalledWith(
      fileId.toString(),
      'Log parsing failed',
    );
  });

  it('lists, retrieves, and deletes log files with ownership enforcement', async () => {
    const doc: logFileRepo.LogFileRecord = {
      _id: fileId,
      ownerId: new Types.ObjectId(ownerId),
      originalFilename: 'app.log',
      mimeType: 'text/plain',
      fileSizeBytes: 10,
      processingStatus: ProcessingStatus.COMPLETED,
      processingError: null,
      totalLineCount: 1,
      parsedEntryCount: 1,
      malformedLineCount: 0,
      severityCounts: { error: 0, warn: 0, info: 1, debug: 0, trace: 0, fatal: 0, unknown: 0 },
      loggers: ['App'],
      earliestTimestamp: now,
      latestTimestamp: now,
      processedAt: now,
      createdAt: now,
      updatedAt: now,
    };

    jest.mocked(logFileRepo.findLogFilesPaginated).mockResolvedValueOnce({
      items: [doc],
      pageInfo: { limit: 20, nextCursor: null, hasNextPage: false },
    });
    const listResult = await listLogFilesService(ownerId, {});
    expect(listResult.items).toHaveLength(1);

    jest.mocked(logFileRepo.findLogFileByIdForOwner).mockResolvedValueOnce(doc);
    const single = await getLogFileByIdService(ownerId, fileId.toString());
    expect(single.id).toBe(fileId.toString());

    jest.mocked(logFileRepo.findLogFileByIdForOwner).mockResolvedValueOnce(null);
    await expect(getLogFileByIdService(ownerId, fileId.toString())).rejects.toThrow(
      'Log file not found',
    );

    jest.mocked(logFileRepo.deleteLogFileForOwner).mockResolvedValueOnce(doc);
    jest.mocked(logEntryRepo.deleteLogEntriesByFileId).mockResolvedValueOnce();
    jest.mocked(errorGroupRepo.deleteErrorGroupsByFileId).mockResolvedValueOnce();
    await deleteLogFileService(ownerId, fileId.toString());
    expect(logEntryRepo.deleteLogEntriesByFileId).toHaveBeenCalledWith(fileId.toString(), ownerId);
    expect(errorGroupRepo.deleteErrorGroupsByFileId).toHaveBeenCalledWith(
      fileId.toString(),
      ownerId,
    );

    jest.mocked(logFileRepo.deleteLogFileForOwner).mockResolvedValueOnce(null);
    await expect(deleteLogFileService(ownerId, fileId.toString())).rejects.toThrow(
      'Log file not found',
    );
  });
});
