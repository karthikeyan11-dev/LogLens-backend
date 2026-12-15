import { Types } from 'mongoose';

import { type RefreshSession, RefreshSessionModel } from '../model/refreshSession.model';

export type RefreshSessionRecord = {
  _id: Types.ObjectId;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  revokedAt: Date | null;
  replacedByTokenHash: string | null;
  createdAt: Date;
};

export type CreateRefreshSessionInput = {
  userId: string;
  tokenHash: string;
  expiresAt: Date;
};

type RefreshSessionDocLike = Pick<
  RefreshSession,
  'userId' | 'tokenHash' | 'expiresAt' | 'revokedAt' | 'replacedByTokenHash' | 'createdAt'
> & {
  _id: Types.ObjectId;
};

const toUserIdString = (userId: RefreshSession['userId']): string => {
  if (typeof userId === 'string') {
    return userId;
  }
  if (userId instanceof Types.ObjectId) {
    return userId.toHexString();
  }
  return userId._id.toHexString();
};

const mapRefreshSessionDoc = (doc: RefreshSessionDocLike): RefreshSessionRecord => ({
  _id: doc._id,
  userId: toUserIdString(doc.userId),
  tokenHash: doc.tokenHash,
  expiresAt: doc.expiresAt,
  revokedAt: doc.revokedAt,
  replacedByTokenHash: doc.replacedByTokenHash,
  createdAt: doc.createdAt,
});

export const createRefreshSession = async (
  input: CreateRefreshSessionInput,
): Promise<RefreshSessionRecord> => {
  const created = await RefreshSessionModel.create({
    userId: input.userId,
    tokenHash: input.tokenHash,
    expiresAt: input.expiresAt,
    revokedAt: null,
    replacedByTokenHash: null,
  });

  return mapRefreshSessionDoc(created);
};

export const consumeRefreshSessionAtomically = async (
  tokenHash: string,
  replacedByTokenHash: string,
  now: Date = new Date(),
): Promise<RefreshSessionRecord | null> => {
  const doc = await RefreshSessionModel.findOneAndUpdate(
    {
      tokenHash,
      revokedAt: null,
      expiresAt: { $gt: now },
    },
    {
      $set: {
        revokedAt: now,
        replacedByTokenHash,
      },
    },
    { new: true },
  )
    .lean()
    .exec();

  return doc ? mapRefreshSessionDoc(doc) : null;
};

export const findRefreshSessionByHash = async (
  tokenHash: string,
): Promise<RefreshSessionRecord | null> => {
  const doc = await RefreshSessionModel.findOne({ tokenHash }).lean().exec();
  return doc ? mapRefreshSessionDoc(doc) : null;
};

export const revokeRefreshSessionByHash = async (
  tokenHash: string,
  userId: string,
  now: Date = new Date(),
): Promise<void> => {
  await RefreshSessionModel.updateOne(
    {
      tokenHash,
      userId,
      revokedAt: null,
    },
    { $set: { revokedAt: now } },
  ).exec();
};

export const revokeAllRefreshSessionsForUser = async (
  userId: string,
  now: Date = new Date(),
): Promise<void> => {
  await RefreshSessionModel.updateMany(
    {
      userId,
      revokedAt: null,
    },
    { $set: { revokedAt: now } },
  ).exec();
};
