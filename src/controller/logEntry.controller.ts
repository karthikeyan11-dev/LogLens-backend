import {
  listAllLogEntriesService,
  listLogEntryLoggersService,
  listLogFileEntriesService,
} from '../service/logEntry.service';
import type { TypedRequest } from '../types/api';
import type { TypedNext, TypedResponse } from '../types/express';
import { AppError } from '../utils/AppError';

export const listAllLogEntries = async (
  req: TypedRequest['listAllLogEntries'],
  res: TypedResponse<'listAllLogEntries'>,
  next: TypedNext,
): Promise<void> => {
  try {
    if (!req.authUser) {
      throw AppError.unauthorized('Authentication required');
    }

    const query = req.query;
    const result = await listAllLogEntriesService(req.authUser.id, {
      cursor: query.cursor,
      limit: query.limit,
      fileId: query.fileId,
      search: query.search,
      severity: query.severity,
      isMalformed: query.isMalformed,
      logger: query.logger,
      fingerprint: query.fingerprint,
      fromDate: query.fromDate,
      toDate: query.toDate,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
    });

    res.status(200).json(result);
  } catch (err: unknown) {
    next(err);
  }
};

export const listLogFileEntries = async (
  req: TypedRequest['listLogFileEntries'],
  res: TypedResponse<'listLogFileEntries'>,
  next: TypedNext,
): Promise<void> => {
  try {
    if (!req.authUser) {
      throw AppError.unauthorized('Authentication required');
    }

    const query = req.query;
    const result = await listLogFileEntriesService(req.authUser.id, req.params.fileId, {
      cursor: query.cursor,
      limit: query.limit,
      search: query.search,
      severity: query.severity,
      isMalformed: query.isMalformed,
      logger: query.logger,
      fingerprint: query.fingerprint,
      fromDate: query.fromDate,
      toDate: query.toDate,
      sortBy: query.sortBy,
      sortOrder: query.sortOrder,
    });

    res.status(200).json(result);
  } catch (err: unknown) {
    next(err);
  }
};

export const listLogEntryLoggers = async (
  req: TypedRequest['listLogEntryLoggers'],
  res: TypedResponse<'listLogEntryLoggers'>,
  next: TypedNext,
): Promise<void> => {
  try {
    if (!req.authUser) {
      throw AppError.unauthorized('Authentication required');
    }

    const result = await listLogEntryLoggersService(req.authUser.id, {
      fileId: req.query.fileId,
      search: req.query.search,
      page: req.query.page,
      limit: req.query.limit,
    });
    res.status(200).json(result);
  } catch (err: unknown) {
    next(err);
  }
};
