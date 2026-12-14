import {
  deleteLogFileService,
  getLogFileByIdService,
  listLogFilesService,
  uploadLogFileAsyncService,
} from '../service/logFile.service';
import type { TypedRequest } from '../types/api';
import type { TypedNext, TypedResponse } from '../types/express';
import { AppError } from '../utils/AppError';

export const uploadLogFile = async (
  req: TypedRequest['uploadLogFile'],
  res: TypedResponse<'uploadLogFile'>,
  next: TypedNext,
): Promise<void> => {
  try {
    if (!req.authUser) {
      throw AppError.unauthorized('Authentication required');
    }

    const rawFile = Array.isArray(req.files) ? req.files[0] : req.file;
    const summary = await uploadLogFileAsyncService({
      ownerId: req.authUser.id,
      file: rawFile,
    });

    res.status(202).json(summary);
  } catch (err: unknown) {
    next(err);
  }
};

export const listLogFiles = async (
  req: TypedRequest['listLogFiles'],
  res: TypedResponse<'listLogFiles'>,
  next: TypedNext,
): Promise<void> => {
  try {
    if (!req.authUser) {
      throw AppError.unauthorized('Authentication required');
    }

    const query = req.query;
    const result = await listLogFilesService(req.authUser.id, {
      cursor: query.cursor,
      limit: query.limit,
      search: query.search,
      status: query.status,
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

export const getLogFileById = async (
  req: TypedRequest['getLogFileById'],
  res: TypedResponse<'getLogFileById'>,
  next: TypedNext,
): Promise<void> => {
  try {
    if (!req.authUser) {
      throw AppError.unauthorized('Authentication required');
    }

    const summary = await getLogFileByIdService(req.authUser.id, req.params.fileId);
    res.status(200).json(summary);
  } catch (err: unknown) {
    next(err);
  }
};

export const deleteLogFile = async (
  req: TypedRequest['deleteLogFile'],
  res: TypedResponse<'deleteLogFile'>,
  next: TypedNext,
): Promise<void> => {
  try {
    if (!req.authUser) {
      throw AppError.unauthorized('Authentication required');
    }

    await deleteLogFileService(req.authUser.id, req.params.fileId);
    res.status(200).json({ message: 'Log file deleted successfully' });
  } catch (err: unknown) {
    next(err);
  }
};
