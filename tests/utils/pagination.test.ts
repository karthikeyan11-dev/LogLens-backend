import { Types } from 'mongoose';

import { SortDirection } from '../../src/constants/log';
import {
  buildCursorCondition,
  buildDateRangeFilter,
  decodeCursor,
  encodeCursor,
  escapeRegex,
} from '../../src/utils/pagination';

describe('pagination utils', () => {
  it('escapes regex metacharacters safely', () => {
    expect(escapeRegex('app.(prod)+[1]?')).toBe('app\\.\\(prod\\)\\+\\[1\\]\\?');
  });

  it('encodes and decodes valid cursors and rejects malformed cursors', () => {
    const id = new Types.ObjectId().toString();
    const encoded = encodeCursor({
      sortBy: 'createdAt',
      sortOrder: SortDirection.DESC,
      sortValue: '2026-12-13T10:00:00.000Z',
      id,
    });

    expect(decodeCursor(encoded, 'createdAt', SortDirection.DESC)).toEqual({
      sortBy: 'createdAt',
      sortOrder: SortDirection.DESC,
      sortValue: '2026-12-13T10:00:00.000Z',
      id,
    });

    expect(() => decodeCursor('not-valid-base64-json', 'createdAt', SortDirection.DESC)).toThrow(
      'Invalid pagination cursor',
    );
    expect(() => decodeCursor(encoded, 'lineNumber', SortDirection.DESC)).toThrow(
      'Invalid pagination cursor',
    );

    const badSortValue = Buffer.from(
      JSON.stringify({ sortBy: 'createdAt', sortOrder: 'desc', sortValue: {}, id }),
      'utf8',
    ).toString('base64url');
    expect(() => decodeCursor(badSortValue, 'createdAt', SortDirection.DESC)).toThrow(
      'Invalid pagination cursor',
    );
  });

  it('builds cursor conditions for non-null, null, and date fields in asc and desc order', () => {
    const id = new Types.ObjectId().toString();

    const descDate = buildCursorCondition(
      'timestamp',
      SortDirection.DESC,
      {
        sortBy: 'timestamp',
        sortOrder: SortDirection.DESC,
        sortValue: '2026-12-13T10:00:00.000Z',
        id,
      },
      true,
    );
    expect(descDate.$or).toHaveLength(3);

    const ascNum = buildCursorCondition(
      'lineNumber',
      SortDirection.ASC,
      { sortBy: 'lineNumber', sortOrder: SortDirection.ASC, sortValue: 50, id },
      false,
    );
    expect(ascNum.$or).toHaveLength(2);

    const descNull = buildCursorCondition(
      'timestamp',
      SortDirection.DESC,
      { sortBy: 'timestamp', sortOrder: SortDirection.DESC, sortValue: null, id },
      true,
    );
    expect(descNull).toEqual({ timestamp: null, _id: { $lt: new Types.ObjectId(id) } });

    const ascNull = buildCursorCondition(
      'timestamp',
      SortDirection.ASC,
      { sortBy: 'timestamp', sortOrder: SortDirection.ASC, sortValue: null, id },
      true,
    );
    expect(ascNull.$or).toHaveLength(2);

    expect(() =>
      buildCursorCondition(
        'timestamp',
        SortDirection.DESC,
        { sortBy: 'timestamp', sortOrder: SortDirection.DESC, sortValue: 'invalid-date', id },
        true,
      ),
    ).toThrow('Invalid pagination cursor');
  });

  it('builds and validates date range filters', () => {
    expect(buildDateRangeFilter()).toBeUndefined();

    const range = buildDateRangeFilter('2026-12-01T00:00:00Z', '2026-12-13T23:59:59Z');
    expect(range?.$gte).toBeInstanceOf(Date);
    expect(range?.$lte).toBeInstanceOf(Date);

    expect(() => buildDateRangeFilter('bad-date', undefined)).toThrow('Invalid fromDate parameter');
    expect(() => buildDateRangeFilter(undefined, 'bad-date')).toThrow('Invalid toDate parameter');
    expect(() => buildDateRangeFilter('2026-12-14T00:00:00Z', '2026-12-13T00:00:00Z')).toThrow(
      'fromDate must be less than or equal to toDate',
    );
  });
});
