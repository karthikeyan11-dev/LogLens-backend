import { Types } from 'mongoose';

import { ErrorGroupSortField, LogSeverity } from '../../src/constants/log';
import {
  deleteErrorGroupsByFileId,
  findAllErrorGroupsByFile,
  findErrorGroupsByFilePaginated,
  replaceErrorGroupsForFile,
} from '../../src/repo/errorGroup.repo';

const mockErrorGroupModel = {
  deleteMany: jest.fn(),
  insertMany: jest.fn(),
  find: jest.fn(),
  countDocuments: jest.fn(),
};

jest.mock('../../src/model/errorGroup.model', () => ({
  get ErrorGroupModel() {
    return mockErrorGroupModel;
  },
}));

describe('errorGroup.repo', () => {
  const fileId = new Types.ObjectId().toString();
  const ownerId = new Types.ObjectId().toString();

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('replaces error groups idempotently and handles empty group lists', async () => {
    const deleteExec = jest.fn().mockResolvedValue(undefined);
    mockErrorGroupModel.deleteMany.mockReturnValue({ exec: deleteExec });
    mockErrorGroupModel.insertMany.mockResolvedValue([]);

    await replaceErrorGroupsForFile(fileId, ownerId, []);
    expect(deleteExec).toHaveBeenCalledTimes(1);
    expect(mockErrorGroupModel.insertMany).not.toHaveBeenCalled();

    const now = new Date('2026-12-14T10:00:00.000Z');
    await replaceErrorGroupsForFile(fileId, ownerId, [
      {
        fingerprint: 'fp-1',
        normalizedMessage: 'Timeout on <ip>',
        sampleRawMessage: 'Timeout on 10.0.0.1',
        severity: LogSeverity.ERROR,
        occurrenceCount: 3,
        firstSeenAt: now,
        lastSeenAt: now,
      },
    ]);
    expect(mockErrorGroupModel.insertMany).toHaveBeenCalledTimes(1);

    await deleteErrorGroupsByFileId(fileId, ownerId);
    expect(deleteExec).toHaveBeenCalledTimes(3);
  });

  it('queries paginated and all error groups for a file', async () => {
    const sampleDoc = {
      _id: new Types.ObjectId(),
      logFileId: new Types.ObjectId(fileId),
      ownerId: new Types.ObjectId(ownerId),
      fingerprint: 'fp-1',
      normalizedMessage: 'Timeout',
      sampleRawMessage: 'Timeout',
      severity: LogSeverity.ERROR,
      occurrenceCount: 5,
      firstSeenAt: null,
      lastSeenAt: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    mockErrorGroupModel.find.mockReturnValue({
      sort: jest.fn().mockReturnValue({
        skip: jest.fn().mockReturnValue({
          limit: jest.fn().mockReturnValue({
            lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue([sampleDoc]) }),
          }),
        }),
      }),
    });
    mockErrorGroupModel.countDocuments.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValueOnce(1),
    });

    const page = await findErrorGroupsByFilePaginated({
      logFileId: fileId,
      ownerId,
      severity: LogSeverity.ERROR,
      sortBy: ErrorGroupSortField.OCCURRENCE_COUNT,
      page: 1,
      limit: 10,
    });
    expect(page).toEqual({ items: [sampleDoc], total: 1 });

    mockErrorGroupModel.countDocuments.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValueOnce(0),
    });
    await findErrorGroupsByFilePaginated({
      logFileId: fileId,
      ownerId,
      sortBy: ErrorGroupSortField.LAST_SEEN_AT,
      page: 2,
      limit: 10,
    });

    mockErrorGroupModel.find.mockReturnValueOnce({
      sort: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValueOnce([sampleDoc]) }),
      }),
    });
    expect(await findAllErrorGroupsByFile(fileId, ownerId)).toEqual([sampleDoc]);
  });
});
