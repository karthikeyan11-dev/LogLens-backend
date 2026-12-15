import { Types } from 'mongoose';

import { SortDirection } from '../constants/log';
import { AppError } from './AppError';

export type CursorPayload = {
  readonly sortBy: string;
  readonly sortOrder: SortDirection;
  readonly sortValue: string | number | null;
  readonly id: string;
};

export type CursorPageResult<T> = {
  readonly items: T[];
  readonly pageInfo: {
    readonly limit: number;
    readonly nextCursor: string | null;
    readonly hasNextPage: boolean;
  };
};

export const escapeRegex = (value: string): string => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export const encodeCursor = (payload: CursorPayload): string =>
  Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');

export const decodeCursor = (
  rawCursor: string,
  expectedSortBy: string,
  expectedSortOrder: SortDirection,
): CursorPayload => {
  try {
    const decoded = Buffer.from(rawCursor, 'base64url').toString('utf8');
    const parsed = JSON.parse(decoded) as Partial<CursorPayload>;

    if (
      typeof parsed.id !== 'string' ||
      !Types.ObjectId.isValid(parsed.id) ||
      parsed.sortBy !== expectedSortBy ||
      parsed.sortOrder !== expectedSortOrder ||
      (parsed.sortValue !== null &&
        typeof parsed.sortValue !== 'string' &&
        typeof parsed.sortValue !== 'number')
    ) {
      throw new Error('Invalid cursor structure');
    }

    return {
      sortBy: parsed.sortBy,
      sortOrder: parsed.sortOrder,
      sortValue: parsed.sortValue,
      id: parsed.id,
    };
  } catch {
    throw AppError.badRequest('Invalid pagination cursor');
  }
};

export const buildCursorCondition = (
  sortField: string,
  sortOrder: SortDirection,
  cursor: CursorPayload,
  isDateField: boolean,
): Record<string, unknown> => {
  const cmp = sortOrder === SortDirection.DESC ? '$lt' : '$gt';
  const cursorId = new Types.ObjectId(cursor.id);

  if (cursor.sortValue === null) {
    if (sortOrder === SortDirection.DESC) {
      return { [sortField]: null, _id: { [cmp]: cursorId } };
    }
    return {
      $or: [{ [sortField]: null, _id: { [cmp]: cursorId } }, { [sortField]: { $ne: null } }],
    };
  }

  let typedValue: Date | string | number = cursor.sortValue;
  if (isDateField) {
    const parsedDate = new Date(String(cursor.sortValue));
    if (Number.isNaN(parsedDate.getTime())) {
      throw AppError.badRequest('Invalid pagination cursor');
    }
    typedValue = parsedDate;
  }

  const branches: Record<string, unknown>[] = [
    { [sortField]: { [cmp]: typedValue } },
    { [sortField]: typedValue, _id: { [cmp]: cursorId } },
  ];

  // In MongoDB descending sort, null values sort after non-null values but $lt does not match null.
  if (sortOrder === SortDirection.DESC) {
    branches.push({ [sortField]: null });
  }

  return { $or: branches };
};

export const buildDateRangeFilter = (
  fromDate?: string,
  toDate?: string,
): Record<string, Date> | undefined => {
  if (!fromDate && !toDate) {
    return undefined;
  }

  const range: Record<string, Date> = {};
  if (fromDate) {
    const parsedFrom = new Date(fromDate);
    if (Number.isNaN(parsedFrom.getTime())) {
      throw AppError.badRequest('Invalid fromDate parameter');
    }
    range.$gte = parsedFrom;
  }

  if (toDate) {
    const parsedTo = new Date(toDate);
    if (Number.isNaN(parsedTo.getTime())) {
      throw AppError.badRequest('Invalid toDate parameter');
    }
    range.$lte = parsedTo;
  }

  if (range.$gte && range.$lte && range.$gte.getTime() > range.$lte.getTime()) {
    throw AppError.badRequest('fromDate must be less than or equal to toDate');
  }

  return range;
};
