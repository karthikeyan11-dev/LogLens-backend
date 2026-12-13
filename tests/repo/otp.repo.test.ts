import { Types } from 'mongoose';

import { OtpPurpose } from '../../src/constants/otp';
import { OtpModel } from '../../src/model/otp.model';
import {
  createOtp,
  findLatestActiveOtp,
  incrementOtpAttempts,
  invalidateOtpsForEmail,
  markOtpUsed,
  markOtpVerified,
} from '../../src/repo/otp.repo';

describe('otp repo', () => {
  it('invalidateOtpsForEmail marks unused OTPs as used', async () => {
    const exec = jest.fn().mockResolvedValue({});
    jest.spyOn(OtpModel, 'updateMany').mockReturnValue({ exec } as never);

    await invalidateOtpsForEmail('  DEV@LogLens.dev ', OtpPurpose.PASSWORD_RESET);
    expect(OtpModel.updateMany).toHaveBeenCalledWith(
      { email: 'dev@loglens.dev', purpose: OtpPurpose.PASSWORD_RESET, usedAt: null },
      { $set: { usedAt: expect.any(Date) } },
    );
  });

  it('createOtp persists normalized OTP record', async () => {
    const now = new Date();
    const expiresAt = new Date(now.getTime() + 600_000);
    const id = new Types.ObjectId();

    jest.spyOn(OtpModel, 'create').mockResolvedValue({
      _id: id,
      email: 'dev@loglens.dev',
      otpHash: 'hash',
      purpose: OtpPurpose.PASSWORD_RESET,
      expiresAt,
      attempts: 0,
      verifiedAt: null,
      usedAt: null,
      createdAt: now,
    } as never);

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
      usedAt: null,
      createdAt: now,
    });
  });

  it('findLatestActiveOtp queries newest unused OTP', async () => {
    const exec = jest.fn().mockResolvedValue(null);
    const lean = jest.fn().mockReturnValue({ exec });
    const sort = jest.fn().mockReturnValue({ lean });
    jest.spyOn(OtpModel, 'findOne').mockReturnValue({ sort });

    const found = await findLatestActiveOtp('DEV@LogLens.dev', OtpPurpose.PASSWORD_RESET);
    expect(found).toBeNull();
    expect(OtpModel.findOne).toHaveBeenCalledWith({
      email: 'dev@loglens.dev',
      purpose: OtpPurpose.PASSWORD_RESET,
      usedAt: null,
    });
    expect(sort).toHaveBeenCalledWith({ createdAt: -1 });
  });

  it('incrementOtpAttempts, markOtpVerified, and markOtpUsed update OTP state', async () => {
    const exec = jest.fn().mockResolvedValue({});
    jest.spyOn(OtpModel, 'updateOne').mockReturnValue({ exec });

    await incrementOtpAttempts('otp-1');
    expect(OtpModel.updateOne).toHaveBeenCalledWith({ _id: 'otp-1' }, { $inc: { attempts: 1 } });

    await markOtpVerified('otp-1');
    expect(OtpModel.updateOne).toHaveBeenCalledWith(
      { _id: 'otp-1' },
      { $set: { verifiedAt: expect.any(Date) } },
    );

    await markOtpUsed('otp-1');
    expect(OtpModel.updateOne).toHaveBeenCalledWith(
      { _id: 'otp-1' },
      { $set: { usedAt: expect.any(Date) } },
    );
  });
});
