import {
  deleteLogFile,
  getLogFileById,
  listLogFiles,
  uploadLogFile,
} from '../../src/controller/logFile.controller';
import * as logFileService from '../../src/service/logFile.service';
import type { TypedRequest } from '../../src/types/api';
import type { TypedResponse } from '../../src/types/express';

jest.mock('../../src/service/logFile.service');

describe('logFile.controller', () => {
  it('requires authUser, handles req.files or req.file, and forwards errors', async () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const res = { status } as unknown as TypedResponse<'uploadLogFile'>;
    const next = jest.fn();

    await uploadLogFile({} as TypedRequest['uploadLogFile'], res, next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 401 }));

    const summary = { id: 'f1' } as never;
    jest.mocked(logFileService.uploadLogFileAsyncService).mockResolvedValueOnce(summary);
    const fakeFile = {
      originalname: 'a.log',
      mimetype: 'text/plain',
      size: 5,
      buffer: Buffer.from('hello'),
    };
    await uploadLogFile(
      { authUser: { id: 'u1' }, files: [fakeFile] } as unknown as TypedRequest['uploadLogFile'],
      res,
      next,
    );
    expect(status).toHaveBeenCalledWith(202);
    expect(json).toHaveBeenCalledWith(summary);

    jest.mocked(logFileService.uploadLogFileAsyncService).mockResolvedValueOnce(summary);
    await uploadLogFile(
      { authUser: { id: 'u1' }, file: fakeFile } as unknown as TypedRequest['uploadLogFile'],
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

    await listLogFiles(
      { query: {} } as TypedRequest['listLogFiles'],
      { status } as unknown as TypedResponse<'listLogFiles'>,
      next,
    );
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 401 }));

    const listPayload = {
      items: [],
      pageInfo: { limit: 20, nextCursor: null, hasNextPage: false },
    };
    jest.mocked(logFileService.listLogFilesService).mockResolvedValueOnce(listPayload);
    await listLogFiles(
      { authUser: { id: 'u1' }, query: { limit: 10 } } as unknown as TypedRequest['listLogFiles'],
      { status } as unknown as TypedResponse<'listLogFiles'>,
      next,
    );
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(listPayload);

    await getLogFileById(
      { params: { fileId: 'f1' } } as TypedRequest['getLogFileById'],
      { status } as unknown as TypedResponse<'getLogFileById'>,
      next,
    );
    expect(next).toHaveBeenLastCalledWith(expect.objectContaining({ statusCode: 401 }));

    const summary = { id: 'f1' } as never;
    jest.mocked(logFileService.getLogFileByIdService).mockResolvedValueOnce(summary);
    await getLogFileById(
      {
        authUser: { id: 'u1' },
        params: { fileId: 'f1' },
      } as unknown as TypedRequest['getLogFileById'],
      { status } as unknown as TypedResponse<'getLogFileById'>,
      next,
    );
    expect(json).toHaveBeenLastCalledWith(summary);

    await deleteLogFile(
      { params: { fileId: 'f1' } } as TypedRequest['deleteLogFile'],
      { status } as unknown as TypedResponse<'deleteLogFile'>,
      next,
    );
    expect(next).toHaveBeenLastCalledWith(expect.objectContaining({ statusCode: 401 }));

    jest.mocked(logFileService.deleteLogFileService).mockResolvedValueOnce();
    await deleteLogFile(
      {
        authUser: { id: 'u1' },
        params: { fileId: 'f1' },
      } as unknown as TypedRequest['deleteLogFile'],
      { status } as unknown as TypedResponse<'deleteLogFile'>,
      next,
    );
    expect(json).toHaveBeenLastCalledWith({ message: 'Log file deleted successfully' });
  });
});
