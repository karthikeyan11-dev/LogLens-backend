import { Types } from 'mongoose';

import { OtpPurpose } from '../../src/constants/otp';
import {
  consumeResetTokenAtomically,
  createOtp,
  findLatestActiveOtp,
  incrementOtpAttempts,
  invalidateOtpsForEmail,
  storeVerifiedResetToken,
} from '../../src/repo/otp.repo';

const mockOtpModel = {
  updateMany: jest.fn(),
  create: jest.fn(),
  findOne: jest.fn(),
  updateOne: jest.fn(),
  findOneAndUpdate: jest.fn(),
};

jest.mock('../../src/model/otp.model', () => ({
  get OtpModel() {
    return mockOtpModel;
  },
}));

describe('otp repo', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('invalidateOtpsForEmail marks unused OTPs as used and clears reset token fields', async () => {
    const exec = jest.fn().mockResolvedValue({});
    mockOtpModel.updateMany.mockReturnValue({ exec });

    await invalidateOtpsForEmail('  DEV@LogLens.dev ', OtpPurpose.PASSWORD_RESET);
    expect(mockOtpModel.updateMany).toHaveBeenCalledWith(
      { email: 'dev@loglens.dev', purpose: OtpPurpose.PASSWORD_RESET, usedAt: null },
      {
        $set: {
          usedAt: expect.any(Date),
          resetTokenHash: null,
          resetTokenExpiresAt: null,
        },
      },
    );
  });

  it('createOtp persists normalized OTP record', async () => {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 600_000);
    const id = new Types.ObjectId();

    mockOtpModel.create.mockResolvedValue({
      _id: id,
      email: 'dev@loglens.dev',
      otpHash: 'hash',
      purpose: OtpPurpose.PASSWORD_RESET,
      expiresAt,
      attempts: 0,
      verifiedAt: null,
      resetTokenHash: null,
      resetTokenExpiresAt: null,
      usedAt: null,
      createdAt: now,
    });

    const created = await createOtp({
      email: ' DEV@LogLens.dev ',
      otpHash: 'hash',
      purpose: OtpPurpose.PASSWORD_RESET,
      expiresAt,
    });

    expect(created).toEqual({
      _id: id,
      email: 'dev@loglens.dev',
      otpHash: 'hash',
      purpose: OtpPurpose.PASSWORD_RESET,
      expiresAt,
      attempts: 0,
      verifiedAt: null,
      resetTokenHash: null,
      resetTokenExpiresAt: null,
      usedAt: null,
      createdAt: now,
    });
  });

  it('findLatestActiveOtp queries newest unused OTP', async () => {
    const exec = jest.fn().mockResolvedValue(null);
    const lean = jest.fn().mockReturnValue({ exec });
    const sort = jest.fn().mockReturnValue({ lean });
    mockOtpModel.findOne.mockReturnValue({ sort });

    const found = await findLatestActiveOtp('DEV@LogLens.dev', OtpPurpose.PASSWORD_RESET);
    expect(found).toBeNull();
    expect(mockOtpModel.findOne).toHaveBeenCalledWith({
      email: 'dev@loglens.dev',
      purpose: OtpPurpose.PASSWORD_RESET,
      usedAt: null,
    });
    expect(sort).toHaveBeenCalledWith({ createdAt: -1 });
  });

  it('incrementOtpAttempts and storeVerifiedResetToken update OTP state', async () => {
    const exec = jest.fn().mockResolvedValue({});
    mockOtpModel.updateOne.mockReturnValue({ exec });

    await incrementOtpAttempts('otp-1');
    expect(mockOtpModel.updateOne).toHaveBeenCalledWith(
      { _id: 'otp-1' },
      { $inc: { attempts: 1 } },
    );

    const tokenExpiry = new Date(Date.now() + 600_000);
    await storeVerifiedResetToken('otp-1', 'token-hash', tokenExpiry);
    expect(mockOtpModel.updateOne).toHaveBeenCalledWith(
      { _id: 'otp-1' },
      {
        $set: {
          verifiedAt: expect.any(Date),
          resetTokenHash: 'token-hash',
          resetTokenExpiresAt: tokenExpiry,
        },
      },
    );
  });

  it('consumeResetTokenAtomically atomically claims valid reset token and clears token hash', async () => {
    const now = new Date();
    const exec = jest.fn().mockResolvedValueOnce(null);
    const lean = jest.fn().mockReturnValue({ exec });
    mockOtpModel.findOneAndUpdate.mockReturnValue({ lean });

    const res = await consumeResetTokenAtomically('token-hash', OtpPurpose.PASSWORD_RESET, now);
    expect(res).toBeNull();
    expect(mockOtpModel.findOneAndUpdate).toHaveBeenCalledWith(
      {
        resetTokenHash: 'token-hash',
        purpose: OtpPurpose.PASSWORD_RESET,
        usedAt: null,
        verifiedAt: { $ne: null },
        expiresAt: { $gt: now },
        resetTokenExpiresAt: { $gt: now },
      },
      {
        $set: {
          usedAt: now,
          resetTokenHash: null,
          resetTokenExpiresAt: null,
        },
      },
      { new: true },
    );

    const execDefault = jest.fn().mockResolvedValueOnce(null);
    mockOtpModel.findOneAndUpdate.mockReturnValue({
      lean: jest.fn().mockReturnValue({ exec: execDefault }),
    });
    await consumeResetTokenAtomically('token-hash-2', OtpPurpose.PASSWORD_RESET);
    expect(execDefault).toHaveBeenCalled();

    const execWithEmail = jest.fn().mockResolvedValueOnce(null);
    mockOtpModel.findOneAndUpdate.mockReturnValue({
      lean: jest.fn().mockReturnValue({ exec: execWithEmail }),
    });
    await consumeResetTokenAtomically(
      'token-hash-3',
      OtpPurpose.SIGNUP_VERIFICATION,
      now,
      ' User@Example.com ',
    );
    expect(mockOtpModel.findOneAndUpdate).toHaveBeenLastCalledWith(
      expect.objectContaining({
        purpose: OtpPurpose.SIGNUP_VERIFICATION,
        email: 'user@example.com',
      }),
      expect.any(Object),
      { new: true },
    );
  });
});
