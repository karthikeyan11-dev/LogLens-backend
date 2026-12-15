import { Types } from 'mongoose';

import type { ErrorGroupSortField, LogSeverity } from '../constants/log';
import { ErrorGroupModel } from '../model/errorGroup.model';

export type ErrorGroupSeverity =
  typeof LogSeverity.FATAL | typeof LogSeverity.ERROR | typeof LogSeverity.WARN;

export type ErrorGroupRecord = {
  _id: Types.ObjectId;
  logFileId: Types.ObjectId;
  ownerId: Types.ObjectId;
  fingerprint: string;
  normalizedMessage: string;
  sampleRawMessage: string;
  severity: ErrorGroupSeverity;
  occurrenceCount: number;
  firstSeenAt: Date | null;
  lastSeenAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type CreateErrorGroupInput = {
  readonly fingerprint: string;
  readonly normalizedMessage: string;
  readonly sampleRawMessage: string;
  readonly severity: ErrorGroupSeverity;
  readonly occurrenceCount: number;
  readonly firstSeenAt: Date | null;
  readonly lastSeenAt: Date | null;
};

export type FindErrorGroupsQuery = {
  readonly logFileId: string;
  readonly ownerId: string;
  readonly severity?: ErrorGroupSeverity | undefined;
  readonly sortBy: ErrorGroupSortField;
  readonly page: number;
  readonly limit: number;
};

export type ErrorGroupsPage = {
  readonly items: ErrorGroupRecord[];
  readonly total: number;
};

export const replaceErrorGroupsForFile = async (
  logFileId: string,
  ownerId: string,
  groups: readonly CreateErrorGroupInput[],
): Promise<void> => {
  const fileObjectId = new Types.ObjectId(logFileId);
  const ownerObjectId = new Types.ObjectId(ownerId);

  await ErrorGroupModel.deleteMany({ logFileId: fileObjectId, ownerId: ownerObjectId }).exec();

  if (groups.length === 0) {
    return;
  }

  await ErrorGroupModel.insertMany(
    groups.map((group) => ({
      logFileId: fileObjectId,
      ownerId: ownerObjectId,
      fingerprint: group.fingerprint,
      normalizedMessage: group.normalizedMessage,
      sampleRawMessage: group.sampleRawMessage,
      severity: group.severity,
      occurrenceCount: group.occurrenceCount,
      firstSeenAt: group.firstSeenAt,
      lastSeenAt: group.lastSeenAt,
    })),
    { ordered: false },
  );
};

export const deleteErrorGroupsByFileId = async (
  logFileId: string,
  ownerId: string,
): Promise<void> => {
  await ErrorGroupModel.deleteMany({
    logFileId: new Types.ObjectId(logFileId),
    ownerId: new Types.ObjectId(ownerId),
  }).exec();
};

export const findErrorGroupsByFilePaginated = async (
  query: FindErrorGroupsQuery,
): Promise<ErrorGroupsPage> => {
  const filter: Record<string, unknown> = {
    logFileId: new Types.ObjectId(query.logFileId),
    ownerId: new Types.ObjectId(query.ownerId),
  };

  if (query.severity) {
    filter.severity = query.severity;
  }

  const skip = (query.page - 1) * query.limit;
  const sortSpec: Record<string, 1 | -1> = { [query.sortBy]: -1, _id: 1 };

  const [items, total] = await Promise.all([
    ErrorGroupModel.find(filter)
      .sort(sortSpec)
      .skip(skip)
      .limit(query.limit)
      .lean<ErrorGroupRecord[]>()
      .exec(),
    ErrorGroupModel.countDocuments(filter).exec(),
  ]);

  return { items, total };
};

export const findAllErrorGroupsByFile = async (
  logFileId: string,
  ownerId: string,
): Promise<ErrorGroupRecord[]> =>
  ErrorGroupModel.find({
    logFileId: new Types.ObjectId(logFileId),
    ownerId: new Types.ObjectId(ownerId),
  })
    .sort({ occurrenceCount: -1, _id: 1 })
    .lean<ErrorGroupRecord[]>()
    .exec();
