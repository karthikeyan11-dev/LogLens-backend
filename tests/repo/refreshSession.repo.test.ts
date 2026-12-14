import { Types } from 'mongoose';

import { RefreshSessionModel } from '../../src/model/refreshSession.model';
import {
  consumeRefreshSessionAtomically,
  createRefreshSession,
  findRefreshSessionByHash,
  revokeAllRefreshSessionsForUser,
  revokeRefreshSessionByHash,
} from '../../src/repo/refreshSession.repo';

jest.mock('../../src/model/refreshSession.model', () => ({
  RefreshSessionModel: {
    create: jest.fn(),
    findOneAndUpdate: jest.fn(),
    findOne: jest.fn(),
    updateOne: jest.fn(),
    updateMany: jest.fn(),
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

  it('creates, consumes atomically, finds, and revokes refresh sessions', async () => {
    jest.mocked(RefreshSessionModel.create).mockResolvedValueOnce(doc as never);
    const created = await createRefreshSession({
      userId: userId.toString(),
      tokenHash: 'hash-1',
      expiresAt,
    });
    expect(created.userId).toBe(userId.toString());
    expect(created.tokenHash).toBe('hash-1');

    jest.mocked(RefreshSessionModel.findOneAndUpdate).mockReturnValueOnce({
      lean: () => ({ exec: jest.fn().mockResolvedValueOnce(doc) }),
    } as never);
    const consumed = await consumeRefreshSessionAtomically('hash-1', 'hash-2', now);
    expect(consumed?._id).toEqual(id);

    jest.mocked(RefreshSessionModel.findOneAndUpdate).mockReturnValueOnce({
      lean: () => ({ exec: jest.fn().mockResolvedValueOnce(null) }),
    } as never);
    expect(await consumeRefreshSessionAtomically('missing', 'hash-2')).toBeNull();

    jest.mocked(RefreshSessionModel.findOne).mockReturnValueOnce({
      lean: () => ({ exec: jest.fn().mockResolvedValueOnce(doc) }),
    } as never);
    const found = await findRefreshSessionByHash('hash-1');
    expect(found?.tokenHash).toBe('hash-1');

    jest.mocked(RefreshSessionModel.findOne).mockReturnValueOnce({
      lean: () => ({
        exec: jest.fn().mockResolvedValueOnce({ ...doc, userId: userId.toString() }),
      }),
    } as never);
    expect((await findRefreshSessionByHash('hash-1'))?.userId).toBe(userId.toString());

    jest.mocked(RefreshSessionModel.findOne).mockReturnValueOnce({
      lean: () => ({ exec: jest.fn().mockResolvedValueOnce({ ...doc, userId: { _id: userId } }) }),
    } as never);
    expect((await findRefreshSessionByHash('hash-1'))?.userId).toBe(userId.toString());

    jest.mocked(RefreshSessionModel.findOne).mockReturnValueOnce({
      lean: () => ({ exec: jest.fn().mockResolvedValueOnce(null) }),
    } as never);
    expect(await findRefreshSessionByHash('missing')).toBeNull();

    jest.mocked(RefreshSessionModel.updateOne).mockReturnValue({
      exec: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
    } as never);
    await revokeRefreshSessionByHash('hash-1', userId.toString(), now);
    await revokeRefreshSessionByHash('hash-1', userId.toString());
    expect(RefreshSessionModel.updateOne).toHaveBeenCalled();

    jest.mocked(RefreshSessionModel.updateMany).mockReturnValueOnce({
      exec: jest.fn().mockResolvedValueOnce({ modifiedCount: 2 }),
    } as never);
    await revokeAllRefreshSessionsForUser(userId.toString());
    expect(RefreshSessionModel.updateMany).toHaveBeenCalled();
  });
});
