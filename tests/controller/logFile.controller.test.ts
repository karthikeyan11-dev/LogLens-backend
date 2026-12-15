import express from 'express';

import { ProcessingStatus } from '../../src/constants/log';
import {
  deleteLogFile,
  getLogFileById,
  listLogFiles,
  uploadLogFile,
} from '../../src/controller/logFile.controller';
import type { LogFileSummaryDto } from '../../src/dto/logs/log.dto';
import * as logFileService from '../../src/service/logFile.service';
import type { TypedRequest } from '../../src/types/api';
import type { TypedResponse } from '../../src/types/express';

jest.mock('../../src/service/logFile.service');

describe('logFile.controller', () => {
  const sampleSummary: LogFileSummaryDto = {
    id: 'f1',
    originalFilename: 'a.log',
    mimeType: 'text/plain',
    fileSizeBytes: 5,
    processingStatus: ProcessingStatus.PENDING,
    processingError: null,
    totalLineCount: 0,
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
    processedAt: null,
    createdAt: '2026-12-14T00:00:00.000Z',
  };

  it('requires authUser, handles req.files or req.file, and forwards errors', async () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const res = Object.assign(Object.create(express.response) as TypedResponse<'uploadLogFile'>, {
      status,
    });
    const next = jest.fn();

    await uploadLogFile({} as TypedRequest['uploadLogFile'], res, next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 401 }));

    jest.mocked(logFileService.uploadLogFileAsyncService).mockResolvedValueOnce(sampleSummary);
    const fakeFile = {
      originalname: 'a.log',
      mimetype: 'text/plain',
      size: 5,
      buffer: Buffer.from('hello'),
    };
    await uploadLogFile(
      { authUser: { id: 'u1' }, files: [fakeFile] } as TypedRequest['uploadLogFile'],
      res,
      next,
    );
    expect(status).toHaveBeenCalledWith(202);
    expect(json).toHaveBeenCalledWith(sampleSummary);

    jest.mocked(logFileService.uploadLogFileAsyncService).mockResolvedValueOnce(sampleSummary);
    await uploadLogFile(
      { authUser: { id: 'u1' }, file: fakeFile } as TypedRequest['uploadLogFile'],
      res,
      next,
    );
    expect(logFileService.uploadLogFileAsyncService).toHaveBeenLastCalledWith({
      ownerId: 'u1',
      file: fakeFile,
    });
  });

  it('handles listLogFiles, getLogFileById, and deleteLogFile auth and responses', async () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const next = jest.fn();
    const listRes = Object.assign(
      Object.create(express.response) as TypedResponse<'listLogFiles'>,
      {
        status,
      },
    );
    const detailRes = Object.assign(
      Object.create(express.response) as TypedResponse<'getLogFileById'>,
      { status },
    );
    const deleteRes = Object.assign(
      Object.create(express.response) as TypedResponse<'deleteLogFile'>,
      { status },
    );

    await listLogFiles({ query: {} } as TypedRequest['listLogFiles'], listRes, next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 401 }));

    const listPayload = {
      items: [],
      pageInfo: { limit: 20, nextCursor: null, hasNextPage: false },
    };
    jest.mocked(logFileService.listLogFilesService).mockResolvedValueOnce(listPayload);
    await listLogFiles(
      { authUser: { id: 'u1' }, query: { limit: 10 } } as TypedRequest['listLogFiles'],
      listRes,
      next,
    );
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(listPayload);

    await getLogFileById(
      { params: { fileId: 'f1' } } as TypedRequest['getLogFileById'],
      detailRes,
      next,
    );
    expect(next).toHaveBeenLastCalledWith(expect.objectContaining({ statusCode: 401 }));

    jest.mocked(logFileService.getLogFileByIdService).mockResolvedValueOnce(sampleSummary);
    await getLogFileById(
      {
        authUser: { id: 'u1' },
        params: { fileId: 'f1' },
      } as TypedRequest['getLogFileById'],
      detailRes,
      next,
    );
    expect(json).toHaveBeenLastCalledWith(sampleSummary);

    await deleteLogFile(
      { params: { fileId: 'f1' } } as TypedRequest['deleteLogFile'],
      deleteRes,
      next,
    );
    expect(next).toHaveBeenLastCalledWith(expect.objectContaining({ statusCode: 401 }));

    jest.mocked(logFileService.deleteLogFileService).mockResolvedValueOnce();
    await deleteLogFile(
      {
        authUser: { id: 'u1' },
        params: { fileId: 'f1' },
      } as TypedRequest['deleteLogFile'],
      deleteRes,
      next,
    );
    expect(json).toHaveBeenLastCalledWith({ message: 'Log file deleted successfully' });
  });
});
