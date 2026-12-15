import {
  exportLogFileCsvService,
  getFileAnalyticsService,
  getWorkspaceAnalyticsService,
  listFileErrorGroupsService,
} from '../service/logAnalytics.service';
import type { TypedRequest } from '../types/api';
import type { TypedNext, TypedResponse } from '../types/express';
import { AppError } from '../utils/AppError';

export const getWorkspaceAnalytics = async (
  req: TypedRequest['getWorkspaceAnalytics'],
  res: TypedResponse<'getWorkspaceAnalytics'>,
  next: TypedNext,
): Promise<void> => {
  try {
    if (!req.authUser) {
      throw AppError.unauthorized('Authentication required');
    }

    const result = await getWorkspaceAnalyticsService(req.authUser.id, req.query.granularity);
    res.status(200).json(result);
  } catch (err: unknown) {
    next(err);
  }
};

export const getFileAnalytics = async (
  req: TypedRequest['getFileAnalytics'],
  res: TypedResponse<'getFileAnalytics'>,
  next: TypedNext,
): Promise<void> => {
  try {
    if (!req.authUser) {
      throw AppError.unauthorized('Authentication required');
    }

    const result = await getFileAnalyticsService(
      req.authUser.id,
      req.params.fileId,
      req.query.granularity,
    );
    res.status(200).json(result);
  } catch (err: unknown) {
    next(err);
  }
};

export const listFileErrorGroups = async (
  req: TypedRequest['listFileErrorGroups'],
  res: TypedResponse<'listFileErrorGroups'>,
  next: TypedNext,
): Promise<void> => {
  try {
    if (!req.authUser) {
      throw AppError.unauthorized('Authentication required');
    }

    const result = await listFileErrorGroupsService(req.authUser.id, req.params.fileId, {
      severity: req.query.severity,
      sortBy: req.query.sortBy,
      page: req.query.page,
      limit: req.query.limit,
    });
    res.status(200).json(result);
  } catch (err: unknown) {
    next(err);
  }
};

export const exportLogFileCsv = async (
  req: TypedRequest['exportLogFileCsv'],
  res: TypedResponse<'exportLogFileCsv'>,
  next: TypedNext,
): Promise<void> => {
  try {
    if (!req.authUser) {
      throw AppError.unauthorized('Authentication required');
    }

    const { filename, csvContent } = await exportLogFileCsvService(
      req.authUser.id,
      req.params.fileId,
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).send(csvContent);
  } catch (err: unknown) {
    next(err);
  }
};
