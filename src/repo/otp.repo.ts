import type { Types } from 'mongoose';

import type { OtpPurpose } from '../constants/otp';
import { OtpModel } from '../model/otp.model';

export type OtpRecord = {
  _id: Types.ObjectId;
  email: string;
  otpHash: string;
  purpose: OtpPurpose;
  expiresAt: Date;
  attempts: number;
  verifiedAt: Date | null;
  usedAt: Date | null;
  createdAt: Date;
};

export type CreateOtpInput = {
  email: string;
  otpHash: string;
  purpose: OtpPurpose;
  expiresAt: Date;
};

export const invalidateOtpsForEmail = async (email: string, purpose: OtpPurpose): Promise<void> => {
  await OtpModel.updateMany(
    {
      email: email.toLowerCase().trim(),
      purpose,
      usedAt: null,
    },
    { $set: { usedAt: new Date() } },
  ).exec();
};

export const createOtp = async (input: CreateOtpInput): Promise<OtpRecord> => {
  const created = await OtpModel.create({
    email: input.email.toLowerCase().trim(),
    otpHash: input.otpHash,
    purpose: input.purpose,
    expiresAt: input.expiresAt,
    attempts: 0,
    verifiedAt: null,
    usedAt: null,
  });

  return {
    _id: created._id,
    email: created.email,
    otpHash: created.otpHash,
    purpose: created.purpose,
    expiresAt: created.expiresAt,
    attempts: created.attempts,
    verifiedAt: created.verifiedAt,
    usedAt: created.usedAt,
    createdAt: created.createdAt,
  };
};

export const findLatestActiveOtp = async (
  email: string,
  purpose: OtpPurpose,
): Promise<OtpRecord | null> =>
  OtpModel.findOne({
    email: email.toLowerCase().trim(),
    purpose,
    usedAt: null,
  })
    .sort({ createdAt: -1 })
    .lean<OtpRecord>()
    .exec();

export const incrementOtpAttempts = async (id: string): Promise<void> => {
  await OtpModel.updateOne({ _id: id }, { $inc: { attempts: 1 } }).exec();
};

export const markOtpVerified = async (id: string): Promise<void> => {
  await OtpModel.updateOne({ _id: id }, { $set: { verifiedAt: new Date() } }).exec();
};

export const markOtpUsed = async (id: string): Promise<void> => {
  await OtpModel.updateOne({ _id: id }, { $set: { usedAt: new Date() } }).exec();
};
