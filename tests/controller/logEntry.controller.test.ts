import express from 'express';

import {
  listAllLogEntries,
  listLogEntryLoggers,
  listLogFileEntries,
} from '../../src/controller/logEntry.controller';
import * as logEntryService from '../../src/service/logEntry.service';
import type { TypedRequest } from '../../src/types/api';
import type { TypedResponse } from '../../src/types/express';

jest.mock('../../src/service/logEntry.service');

describe('logEntry.controller', () => {
  it('handles listAllLogEntries auth, query forwarding, and errors', async () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const res = Object.assign(
      Object.create(express.response) as TypedResponse<'listAllLogEntries'>,
      { status },
    );
    const next = jest.fn();

    await listAllLogEntries({ query: {} } as TypedRequest['listAllLogEntries'], res, next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 401 }));

    const payload = { items: [], pageInfo: { limit: 50, nextCursor: null, hasNextPage: false } };
    jest.mocked(logEntryService.listAllLogEntriesService).mockResolvedValueOnce(payload);

    await listAllLogEntries(
      {
        authUser: { id: 'u1' },
        query: { limit: 20, search: 'timeout' },
      } as TypedRequest['listAllLogEntries'],
      res,
      next,
    );
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(payload);
  });

  it('handles listLogFileEntries auth, query forwarding, and errors', async () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const res = Object.assign(
      Object.create(express.response) as TypedResponse<'listLogFileEntries'>,
      { status },
    );
    const next = jest.fn();

    await listLogFileEntries(
      { params: { fileId: 'f1' }, query: {} } as TypedRequest['listLogFileEntries'],
      res,
      next,
    );
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 401 }));

    const payload = { items: [], pageInfo: { limit: 50, nextCursor: null, hasNextPage: false } };
    jest.mocked(logEntryService.listLogFileEntriesService).mockResolvedValueOnce(payload);

    await listLogFileEntries(
      {
        authUser: { id: 'u1' },
        params: { fileId: 'f1' },
        query: { limit: 20 },
      } as TypedRequest['listLogFileEntries'],
      res,
      next,
    );
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(payload);
  });

  it('handles listLogEntryLoggers auth, query forwarding, and errors', async () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const res = Object.assign(
      Object.create(express.response) as TypedResponse<'listLogEntryLoggers'>,
      { status },
    );
    const next = jest.fn();

    await listLogEntryLoggers({ query: {} } as TypedRequest['listLogEntryLoggers'], res, next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 401 }));

    const payload = { loggers: ['auth', 'nginx'], page: 1, limit: 15, total: 2, hasMore: false };
    jest.mocked(logEntryService.listLogEntryLoggersService).mockResolvedValueOnce(payload);

    await listLogEntryLoggers(
      {
        authUser: { id: 'u1' },
        query: { fileId: 'f1', search: 'au', page: 1, limit: 15 },
      } as TypedRequest['listLogEntryLoggers'],
      res,
      next,
    );
    expect(logEntryService.listLogEntryLoggersService).toHaveBeenCalledWith('u1', {
      fileId: 'f1',
      search: 'au',
      page: 1,
      limit: 15,
    });
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(payload);
  });
});
