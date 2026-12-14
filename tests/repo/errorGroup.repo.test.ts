import { Types } from 'mongoose';

import { ErrorGroupSortField, LogSeverity } from '../../src/constants/log';
import { ErrorGroupModel } from '../../src/model/errorGroup.model';
import {
  deleteErrorGroupsByFileId,
  findAllErrorGroupsByFile,
  findErrorGroupsByFilePaginated,
  replaceErrorGroupsForFile,
} from '../../src/repo/errorGroup.repo';

describe('errorGroup.repo', () => {
  const fileId = new Types.ObjectId().toString();
  const ownerId = new Types.ObjectId().toString();

  beforeEach(() => {
    jest.restoreAllMocks();
  });

  it('replaces error groups idempotently and handles empty group lists', async () => {
    const deleteExec = jest.fn().mockResolvedValue(undefined);
    jest.spyOn(ErrorGroupModel, 'deleteMany').mockReturnValue({ exec: deleteExec } as never);
    const insertSpy = jest.spyOn(ErrorGroupModel, 'insertMany').mockResolvedValue([] as never);

    await replaceErrorGroupsForFile(fileId, ownerId, []);
    expect(deleteExec).toHaveBeenCalledTimes(1);
    expect(insertSpy).not.toHaveBeenCalled();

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
    expect(insertSpy).toHaveBeenCalledTimes(1);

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

    jest.spyOn(ErrorGroupModel, 'find').mockReturnValue({
      sort: jest.fn().mockReturnValue({
        skip: jest.fn().mockReturnValue({
          limit: jest.fn().mockReturnValue({
            lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue([sampleDoc]) }),
          }),
        }),
      }),
    } as never);
    jest.spyOn(ErrorGroupModel, 'countDocuments').mockReturnValueOnce({
      exec: jest.fn().mockResolvedValueOnce(1),
    } as never);

    const page = await findErrorGroupsByFilePaginated({
      logFileId: fileId,
      ownerId,
      severity: LogSeverity.ERROR,
      sortBy: ErrorGroupSortField.OCCURRENCE_COUNT,
      page: 1,
      limit: 10,
    });
    expect(page).toEqual({ items: [sampleDoc], total: 1 });

    jest.spyOn(ErrorGroupModel, 'countDocuments').mockReturnValueOnce({
      exec: jest.fn().mockResolvedValueOnce(0),
    } as never);
    await findErrorGroupsByFilePaginated({
      logFileId: fileId,
      ownerId,
      sortBy: ErrorGroupSortField.LAST_SEEN_AT,
      page: 2,
      limit: 10,
    });

    jest.spyOn(ErrorGroupModel, 'find').mockReturnValueOnce({
      sort: jest.fn().mockReturnValue({
        lean: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValueOnce([sampleDoc]) }),
      }),
    } as never);
    expect(await findAllErrorGroupsByFile(fileId, ownerId)).toEqual([sampleDoc]);
  });
});
