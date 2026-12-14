import { Types } from 'mongoose';

import {
  consumeRefreshSessionAtomically,
  createRefreshSession,
  findRefreshSessionByHash,
  revokeAllRefreshSessionsForUser,
  revokeRefreshSessionByHash,
} from '../../src/repo/refreshSession.repo';

const mockRefreshSessionModel = {
  create: jest.fn(),
  findOneAndUpdate: jest.fn(),
  findOne: jest.fn(),
  updateOne: jest.fn(),
  updateMany: jest.fn(),
};

jest.mock('../../src/model/refreshSession.model', () => ({
  get RefreshSessionModel() {
    return mockRefreshSessionModel;
  },
}));

describe('refreshSession repo', () => {
  const id = new Types.ObjectId();
  const userId = new Types.ObjectId();
  const now = new Date('2026-01-01T00:00:00.000Z');
  const expiresAt = new Date('2026-01-08T00:00:00.000Z');

  const doc = {
    _id: id,
    userId,
    tokenHash: 'hash-1',
    expiresAt,
    revokedAt: null,
    replacedByTokenHash: null,
    createdAt: now,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('creates, consumes atomically, finds, and revokes refresh sessions', async () => {
    mockRefreshSessionModel.create.mockResolvedValueOnce(doc);
    const created = await createRefreshSession({
      userId: userId.toString(),
      tokenHash: 'hash-1',
      expiresAt,
    });
    expect(created.userId).toBe(userId.toString());
    expect(created.tokenHash).toBe('hash-1');

    mockRefreshSessionModel.findOneAndUpdate.mockReturnValueOnce({
      lean: () => ({ exec: jest.fn().mockResolvedValueOnce(doc) }),
    });
    const consumed = await consumeRefreshSessionAtomically('hash-1', 'hash-2', now);
    expect(consumed?._id).toEqual(id);

    mockRefreshSessionModel.findOneAndUpdate.mockReturnValueOnce({
      lean: () => ({ exec: jest.fn().mockResolvedValueOnce(null) }),
    });
    expect(await consumeRefreshSessionAtomically('missing', 'hash-2')).toBeNull();

    mockRefreshSessionModel.findOne.mockReturnValueOnce({
      lean: () => ({ exec: jest.fn().mockResolvedValueOnce(doc) }),
    });
    const found = await findRefreshSessionByHash('hash-1');
    expect(found?.tokenHash).toBe('hash-1');

    mockRefreshSessionModel.findOne.mockReturnValueOnce({
      lean: () => ({
        exec: jest.fn().mockResolvedValueOnce({ ...doc, userId: userId.toString() }),
      }),
    });
    expect((await findRefreshSessionByHash('hash-1'))?.userId).toBe(userId.toString());

    mockRefreshSessionModel.findOne.mockReturnValueOnce({
      lean: () => ({ exec: jest.fn().mockResolvedValueOnce({ ...doc, userId: { _id: userId } }) }),
    });
    expect((await findRefreshSessionByHash('hash-1'))?.userId).toBe(userId.toString());

    mockRefreshSessionModel.findOne.mockReturnValueOnce({
      lean: () => ({ exec: jest.fn().mockResolvedValueOnce(null) }),
    });
    expect(await findRefreshSessionByHash('missing')).toBeNull();

    mockRefreshSessionModel.updateOne.mockReturnValue({
      exec: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
    });
    await revokeRefreshSessionByHash('hash-1', userId.toString(), now);
    await revokeRefreshSessionByHash('hash-1', userId.toString());
    expect(mockRefreshSessionModel.updateOne).toHaveBeenCalled();

    mockRefreshSessionModel.updateMany.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValueOnce({ modifiedCount: 2 }),
    });
    await revokeAllRefreshSessionsForUser(userId.toString());
    expect(mockRefreshSessionModel.updateMany).toHaveBeenCalled();
  });
});
