import { Types } from 'mongoose';

import type { AdminUserSortField } from '../constants/admin';
import { ProcessingStatus } from '../constants/log';
import { UserRole } from '../constants/roles';
import type { AdminMetricsResponseDto } from '../dto/admin/admin.dto';
import { ErrorGroupModel, LogFileModel, UserModel } from '../model';
import { escapeRegex } from '../utils/pagination';
import type { SafeUserRecord } from './user.repo';

export type FindAdminUsersQuery = {
  readonly page: number;
  readonly limit: number;
  readonly search?: string | undefined;
  readonly role?: UserRole | undefined;
  readonly isActive?: boolean | undefined;
  readonly sortBy: AdminUserSortField;
  readonly sortOrder: 'asc' | 'desc';
};

export type FindAdminUsersResult = {
  readonly items: SafeUserRecord[];
  readonly total: number;
};

type UserAggregateRow = {
  _id: boolean;
  count: number;
  superAdmins: number;
};

type FileAggregateRow = {
  _id: ProcessingStatus;
  count: number;
  totalSizeBytes: number;
  totalParsedEntries: number;
  totalMalformedLines: number;
};

export const findAdminUsers = async (query: FindAdminUsersQuery): Promise<FindAdminUsersResult> => {
  const filter: Record<string, unknown> = {};

  const trimmedSearch = query.search?.trim();
  if (trimmedSearch && trimmedSearch.length > 0) {
    const regex = { $regex: escapeRegex(trimmedSearch), $options: 'i' };
    filter.$or = [{ email: regex }, { name: regex }];
  }

  if (query.role !== undefined) {
    filter.role = query.role;
  }

  if (query.isActive !== undefined) {
    filter.isActive = query.isActive;
  }

  const direction = query.sortOrder === 'asc' ? 1 : -1;
  const sort: Record<string, 1 | -1> = { [query.sortBy]: direction, _id: direction };
  const skip = (query.page - 1) * query.limit;

  const [items, total] = await Promise.all([
    UserModel.find(filter)
      .select('-passwordHash')
      .sort(sort)
      .skip(skip)
      .limit(query.limit)
      .lean<SafeUserRecord[]>()
      .exec(),
    UserModel.countDocuments(filter).exec(),
  ]);

  return { items, total };
};

export const updateUserActiveStatus = async (
  userId: string,
  isActive: boolean,
  actingAdminId: string,
  now: Date = new Date(),
): Promise<SafeUserRecord | null> =>
  UserModel.findByIdAndUpdate(
    userId,
    {
      $set: {
        isActive,
        deactivatedAt: isActive ? null : now,
        deactivatedBy: isActive ? null : new Types.ObjectId(actingAdminId),
      },
    },
    { new: true },
  )
    .select('-passwordHash')
    .lean<SafeUserRecord>()
    .exec();

export const getPlatformMetrics = async (): Promise<AdminMetricsResponseDto> => {
  const [userRows, fileRows, totalErrorGroups] = await Promise.all([
    UserModel.aggregate<UserAggregateRow>([
      {
        $group: {
          _id: '$isActive',
          count: { $sum: 1 },
          superAdmins: {
            $sum: { $cond: [{ $eq: ['$role', UserRole.SUPER_ADMIN] }, 1, 0] },
          },
        },
      },
    ]).exec(),
    LogFileModel.aggregate<FileAggregateRow>([
      {
        $group: {
          _id: '$processingStatus',
          count: { $sum: 1 },
          totalSizeBytes: { $sum: '$fileSizeBytes' },
          totalParsedEntries: { $sum: '$parsedEntryCount' },
          totalMalformedLines: { $sum: '$malformedLineCount' },
        },
      },
    ]).exec(),
    ErrorGroupModel.countDocuments().exec(),
  ]);

  let active = 0;
  let deactivated = 0;
  let superAdmins = 0;
  for (const row of userRows) {
    if (row._id) {
      active += row.count;
    } else {
      deactivated += row.count;
    }
    superAdmins += row.superAdmins;
  }

  const statusCounts: Record<ProcessingStatus, number> = {
    [ProcessingStatus.PENDING]: 0,
    [ProcessingStatus.PROCESSING]: 0,
    [ProcessingStatus.COMPLETED]: 0,
    [ProcessingStatus.COMPLETED_WITH_ERRORS]: 0,
    [ProcessingStatus.FAILED]: 0,
  };
  let totalFiles = 0;
  let totalSizeBytes = 0;
  let totalParsedEntries = 0;
  let totalMalformedLines = 0;

  for (const row of fileRows) {
    statusCounts[row._id] = row.count;
    totalFiles += row.count;
    totalSizeBytes += row.totalSizeBytes;
    totalParsedEntries += row.totalParsedEntries;
    totalMalformedLines += row.totalMalformedLines;
  }

  return {
    users: {
      total: active + deactivated,
      active,
      deactivated,
      superAdmins,
    },
    files: {
      total: totalFiles,
      pending: statusCounts[ProcessingStatus.PENDING],
      processing: statusCounts[ProcessingStatus.PROCESSING],
      completed: statusCounts[ProcessingStatus.COMPLETED],
      completedWithErrors: statusCounts[ProcessingStatus.COMPLETED_WITH_ERRORS],
      failed: statusCounts[ProcessingStatus.FAILED],
      totalSizeBytes,
    },
    entries: {
      totalParsedEntries,
      totalMalformedLines,
      totalErrorGroups,
    },
  };
};
