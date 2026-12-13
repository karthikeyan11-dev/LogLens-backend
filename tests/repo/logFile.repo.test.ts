import { Types } from 'mongoose';

import { ProcessingStatus } from '../../src/constants/log';
import { LogFileModel } from '../../src/model/logFile.model';
import {
  createLogFile,
  markLogFileCompleted,
  markLogFileFailed,
  markLogFileProcessing,
} from '../../src/repo/logFile.repo';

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
});
