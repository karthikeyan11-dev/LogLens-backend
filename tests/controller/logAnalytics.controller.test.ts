import express from 'express';

import { TimelineGranularity } from '../../src/constants/log';
import {
  exportLogFileCsv,
  getFileAnalytics,
  getWorkspaceAnalytics,
  listFileErrorGroups,
} from '../../src/controller/logAnalytics.controller';
import * as logAnalyticsService from '../../src/service/logAnalytics.service';
import type { TypedRequest } from '../../src/types/api';
import type { TypedResponse } from '../../src/types/express';

jest.mock('../../src/service/logAnalytics.service');

describe('logAnalytics.controller', () => {
  it('handles getWorkspaceAnalytics auth, query forwarding, and errors', async () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const res = Object.assign(
      Object.create(express.response) as TypedResponse<'getWorkspaceAnalytics'>,
      { status },
    );
    const next = jest.fn();

    await getWorkspaceAnalytics({ query: {} } as TypedRequest['getWorkspaceAnalytics'], res, next);
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 401 }));

    const payload = {
      severityCounts: { error: 1, warn: 0, info: 2, debug: 0, trace: 0, fatal: 0, unknown: 0 },
      totalParsedEntries: 3,
      malformedLineCount: 0,
      untimestampedCount: 0,
      granularity: TimelineGranularity.HOUR,
      timeline: [],
    };
    jest.mocked(logAnalyticsService.getWorkspaceAnalyticsService).mockResolvedValueOnce(payload);

    await getWorkspaceAnalytics(
      {
        authUser: { id: 'u1' },
        query: { granularity: TimelineGranularity.HOUR },
      } as TypedRequest['getWorkspaceAnalytics'],
      res,
      next,
    );
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(payload);
  });

  it('handles getFileAnalytics auth, query forwarding, and errors', async () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const res = Object.assign(
      Object.create(express.response) as TypedResponse<'getFileAnalytics'>,
      { status },
    );
    const next = jest.fn();

    await getFileAnalytics(
      { params: { fileId: 'f1' }, query: {} } as TypedRequest['getFileAnalytics'],
      res,
      next,
    );
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 401 }));

    const payload = {
      severityCounts: { error: 1, warn: 0, info: 2, debug: 0, trace: 0, fatal: 0, unknown: 0 },
      totalParsedEntries: 3,
      malformedLineCount: 0,
      untimestampedCount: 0,
      granularity: TimelineGranularity.DAY,
      timeline: [],
    };
    jest.mocked(logAnalyticsService.getFileAnalyticsService).mockResolvedValueOnce(payload);

    await getFileAnalytics(
      {
        authUser: { id: 'u1' },
        params: { fileId: 'f1' },
        query: { granularity: TimelineGranularity.DAY },
      } as TypedRequest['getFileAnalytics'],
      res,
      next,
    );
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(payload);
  });

  it('handles listFileErrorGroups auth, query forwarding, and errors', async () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const res = Object.assign(
      Object.create(express.response) as TypedResponse<'listFileErrorGroups'>,
      { status },
    );
    const next = jest.fn();

    await listFileErrorGroups(
      { params: { fileId: 'f1' }, query: {} } as TypedRequest['listFileErrorGroups'],
      res,
      next,
    );
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 401 }));

    const payload = { items: [], page: 1, limit: 10, total: 0, hasMore: false };
    jest.mocked(logAnalyticsService.listFileErrorGroupsService).mockResolvedValueOnce(payload);

    await listFileErrorGroups(
      {
        authUser: { id: 'u1' },
        params: { fileId: 'f1' },
        query: { page: 1, limit: 10 },
      } as TypedRequest['listFileErrorGroups'],
      res,
      next,
    );
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(payload);
  });

  it('handles exportLogFileCsv auth, CSV headers, and errors', async () => {
    const send = jest.fn();
    const status = jest.fn().mockReturnValue({ send });
    const setHeader = jest.fn();
    const res = Object.assign(
      Object.create(express.response) as TypedResponse<'exportLogFileCsv'>,
      { status, setHeader },
    );
    const next = jest.fn();

    await exportLogFileCsv(
      { params: { fileId: 'f1' } } as TypedRequest['exportLogFileCsv'],
      res,
      next,
    );
    expect(next).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 401 }));

    jest.mocked(logAnalyticsService.exportLogFileCsvService).mockResolvedValueOnce({
      filename: 'api-investigation-report.csv',
      csvContent: 'Field,Value\r\n',
    });

    await exportLogFileCsv(
      {
        authUser: { id: 'u1' },
        params: { fileId: 'f1' },
      } as TypedRequest['exportLogFileCsv'],
      res,
      next,
    );
    expect(setHeader).toHaveBeenCalledWith('Content-Type', 'text/csv; charset=utf-8');
    expect(setHeader).toHaveBeenCalledWith(
      'Content-Disposition',
      'attachment; filename="api-investigation-report.csv"',
    );
    expect(setHeader).toHaveBeenCalledWith('X-Content-Type-Options', 'nosniff');
    expect(status).toHaveBeenCalledWith(200);
    expect(send).toHaveBeenCalledWith('Field,Value\r\n');
  });
});
