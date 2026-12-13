import { uploadLogFile } from '../../src/controller/logFile.controller';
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
    jest.mocked(logFileService.uploadAndParseLogFileService).mockResolvedValueOnce(summary);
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
    expect(status).toHaveBeenCalledWith(201);
    expect(json).toHaveBeenCalledWith(summary);

    jest.mocked(logFileService.uploadAndParseLogFileService).mockResolvedValueOnce(summary);
    await uploadLogFile(
      { authUser: { id: 'u1' }, file: fakeFile } as unknown as TypedRequest['uploadLogFile'],
      res,
      next,
    );
    expect(logFileService.uploadAndParseLogFileService).toHaveBeenLastCalledWith({
      ownerId: 'u1',
      file: fakeFile,
    });
  });
});
