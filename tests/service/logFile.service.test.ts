import { Types } from 'mongoose';

import { ProcessingStatus } from '../../src/constants/log';
import * as logEntryRepo from '../../src/repo/logEntry.repo';
import * as logFileRepo from '../../src/repo/logFile.repo';
import { uploadAndParseLogFileService } from '../../src/service/logFile.service';

jest.mock('../../src/repo/logFile.repo');
jest.mock('../../src/repo/logEntry.repo');

describe('logFile.service', () => {
  const ownerId = new Types.ObjectId().toString();
  const fileId = new Types.ObjectId();
  const now = new Date('2026-12-13T10:00:00.000Z');

  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('validates missing, empty, unsupported extension, binary, and whitespace-only files', async () => {
    await expect(uploadAndParseLogFileService({ ownerId, file: undefined })).rejects.toThrow(
      'A log file is required',
    );

    await expect(
      uploadAndParseLogFileService({
        ownerId,
        file: { originalname: '   ', mimetype: 'text/plain', size: 10, buffer: Buffer.from('x') },
      }),
    ).rejects.toThrow('Uploaded file must have a valid filename');

    await expect(
      uploadAndParseLogFileService({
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
      uploadAndParseLogFileService({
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
      uploadAndParseLogFileService({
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
      uploadAndParseLogFileService({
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

  it('persists parsed entries and returns LogFileSummaryDto, and marks FAILED on error', async () => {
    const content = '2026-12-13T10:00:00Z INFO [App] Ready';
    const baseRecord: logFileRepo.LogFileRecord = {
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
      earliestTimestamp: now,
      latestTimestamp: now,
      processedAt: now,
      createdAt: now,
      updatedAt: now,
    };

    jest.mocked(logFileRepo.createLogFile).mockResolvedValueOnce(baseRecord);
    jest.mocked(logEntryRepo.insertLogEntriesBatch).mockResolvedValueOnce();
    jest.mocked(logFileRepo.markLogFileCompleted).mockResolvedValueOnce(baseRecord);

    const dto = await uploadAndParseLogFileService({
      ownerId,
      file: {
        originalname: '../logs/app.log',
        mimetype: '',
        size: content.length,
        buffer: Buffer.from(content),
      },
    });
    expect(dto.id).toBe(fileId.toString());
    expect(dto.parsedEntryCount).toBe(1);

    jest.mocked(logFileRepo.createLogFile).mockResolvedValueOnce(baseRecord);
    jest.mocked(logEntryRepo.insertLogEntriesBatch).mockResolvedValueOnce();
    jest.mocked(logFileRepo.markLogFileCompleted).mockResolvedValueOnce(null);
    jest.mocked(logFileRepo.markLogFileFailed).mockResolvedValueOnce();
    await expect(
      uploadAndParseLogFileService({
        ownerId,
        file: {
          originalname: 'app.log',
          mimetype: 'text/plain',
          size: content.length,
          buffer: Buffer.from(content),
        },
      }),
    ).rejects.toThrow('Failed to finalize uploaded log file');
    expect(logFileRepo.markLogFileFailed).toHaveBeenCalledWith(
      fileId.toString(),
      'Failed to finalize uploaded log file',
    );

    jest.mocked(logFileRepo.createLogFile).mockResolvedValueOnce(baseRecord);
    jest.mocked(logEntryRepo.insertLogEntriesBatch).mockRejectedValueOnce('string-failure');
    jest.mocked(logFileRepo.markLogFileFailed).mockResolvedValueOnce();
    await expect(
      uploadAndParseLogFileService({
        ownerId,
        file: {
          originalname: 'app.log',
          mimetype: 'text/plain',
          size: content.length,
          buffer: Buffer.from(content),
        },
      }),
    ).rejects.toBe('string-failure');
    expect(logFileRepo.markLogFileFailed).toHaveBeenCalledWith(
      fileId.toString(),
      'Log parsing failed',
    );
  });
});
