import { Types } from 'mongoose';

import { ProcessingStatus } from '../../src/constants/log';
import { UserRole } from '../../src/constants/roles';
import {
  findAdminUsers,
  getPlatformMetrics,
  updateUserActiveStatus,
} from '../../src/repo/admin.repo';

const mockUserModel = {
  find: jest.fn(),
  countDocuments: jest.fn(),
  findByIdAndUpdate: jest.fn(),
  aggregate: jest.fn(),
};

const mockLogFileModel = {
  aggregate: jest.fn(),
};

const mockErrorGroupModel = {
  countDocuments: jest.fn(),
};

jest.mock('../../src/model', () => ({
  get UserModel() {
    return mockUserModel;
  },
  get LogFileModel() {
    return mockLogFileModel;
  },
  get ErrorGroupModel() {
    return mockErrorGroupModel;
  },
}));

describe('admin repo', () => {
  const userId = new Types.ObjectId();
  const adminId = new Types.ObjectId();
  const now = new Date('2026-12-14T10:00:00.000Z');

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('findAdminUsers applies search, role, isActive, pagination, and sort', async () => {
    const execFind = jest.fn().mockResolvedValueOnce([{ _id: userId, email: 'a@b.com' }]);
    const limit = jest.fn().mockReturnValue({ lean: () => ({ exec: execFind }) });
    const skip = jest.fn().mockReturnValue({ limit });
    const sort = jest.fn().mockReturnValue({ skip });
    const select = jest.fn().mockReturnValue({ sort });
    mockUserModel.find.mockReturnValueOnce({ select });
    mockUserModel.countDocuments.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValueOnce(1),
    });

    const res = await findAdminUsers({
      page: 2,
      limit: 10,
      search: 'dev+1',
      role: UserRole.USER,
      isActive: true,
      sortBy: 'name',
      sortOrder: 'asc',
    });

    expect(mockUserModel.find).toHaveBeenCalledWith({
      $or: [
        { email: { $regex: 'dev\\+1', $options: 'i' } },
        { name: { $regex: 'dev\\+1', $options: 'i' } },
      ],
      role: UserRole.USER,
      isActive: true,
    });
    expect(select).toHaveBeenCalledWith('-passwordHash');
    expect(sort).toHaveBeenCalledWith({ name: 1, _id: 1 });
    expect(skip).toHaveBeenCalledWith(10);
    expect(limit).toHaveBeenCalledWith(10);
    expect(res.total).toBe(1);
    expect(res.items).toHaveLength(1);
  });

  it('findAdminUsers works without optional filters and descending sort', async () => {
    const execFind = jest.fn().mockResolvedValueOnce([]);
    const limit = jest.fn().mockReturnValue({ lean: () => ({ exec: execFind }) });
    const skip = jest.fn().mockReturnValue({ limit });
    const sort = jest.fn().mockReturnValue({ skip });
    const select = jest.fn().mockReturnValue({ sort });
    mockUserModel.find.mockReturnValueOnce({ select });
    mockUserModel.countDocuments.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValueOnce(0),
    });

    const res = await findAdminUsers({
      page: 1,
      limit: 20,
      search: '   ',
      sortBy: 'createdAt',
      sortOrder: 'desc',
    });

    expect(mockUserModel.find).toHaveBeenCalledWith({});
    expect(sort).toHaveBeenCalledWith({ createdAt: -1, _id: -1 });
    expect(res.total).toBe(0);
  });

  it('updateUserActiveStatus sets deactivatedAt/deactivatedBy when deactivating and clears when activating', async () => {
    const execUpdate = jest.fn().mockResolvedValueOnce({ _id: userId, isActive: false });
    const select = jest.fn().mockReturnValue({ lean: () => ({ exec: execUpdate }) });
    mockUserModel.findByIdAndUpdate.mockReturnValueOnce({ select });

    const deactivated = await updateUserActiveStatus(
      userId.toString(),
      false,
      adminId.toString(),
      now,
    );
    expect(deactivated?.isActive).toBe(false);
    expect(mockUserModel.findByIdAndUpdate).toHaveBeenCalledWith(
      userId.toString(),
      {
        $set: {
          isActive: false,
          deactivatedAt: now,
          deactivatedBy: new Types.ObjectId(adminId.toString()),
        },
      },
      { new: true },
    );

    const execActivate = jest.fn().mockResolvedValueOnce({ _id: userId, isActive: true });
    const selectActivate = jest.fn().mockReturnValue({ lean: () => ({ exec: execActivate }) });
    mockUserModel.findByIdAndUpdate.mockReturnValueOnce({ select: selectActivate });

    const activated = await updateUserActiveStatus(userId.toString(), true, adminId.toString());
    expect(activated?.isActive).toBe(true);
    expect(mockUserModel.findByIdAndUpdate).toHaveBeenLastCalledWith(
      userId.toString(),
      {
        $set: {
          isActive: true,
          deactivatedAt: null,
          deactivatedBy: null,
        },
      },
      { new: true },
    );
  });

  it('getPlatformMetrics aggregates user, file, and error-group counts', async () => {
    mockUserModel.aggregate.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValueOnce([
        { _id: true, count: 4, superAdmins: 1 },
        { _id: false, count: 2, superAdmins: 0 },
      ]),
    });
    mockLogFileModel.aggregate.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValueOnce([
        {
          _id: ProcessingStatus.COMPLETED,
          count: 3,
          totalSizeBytes: 1500,
          totalParsedEntries: 120,
          totalMalformedLines: 2,
        },
        {
          _id: ProcessingStatus.FAILED,
          count: 1,
          totalSizeBytes: 500,
          totalParsedEntries: 0,
          totalMalformedLines: 0,
        },
      ]),
    });
    mockErrorGroupModel.countDocuments.mockReturnValueOnce({
      exec: jest.fn().mockResolvedValueOnce(9),
    });

    const metrics = await getPlatformMetrics();
    expect(metrics).toEqual({
      users: { total: 6, active: 4, deactivated: 2, superAdmins: 1 },
      files: {
        total: 4,
        pending: 0,
        processing: 0,
        completed: 3,
        completedWithErrors: 0,
        failed: 1,
        totalSizeBytes: 2000,
      },
      entries: {
        totalParsedEntries: 120,
        totalMalformedLines: 2,
        totalErrorGroups: 9,
      },
    });
  });
});
