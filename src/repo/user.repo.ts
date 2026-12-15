import type { Types } from 'mongoose';

import { UserRole } from '../constants/roles';
import { UserModel } from '../model/user.model';

export type SafeUserRecord = {
  _id: Types.ObjectId;
  email: string;
  name: string;
  role: UserRole;
  isActive: boolean;
  deactivatedAt: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

export type UserWithPasswordRecord = SafeUserRecord & {
  passwordHash: string;
};

export type CreateUserInput = {
  email: string;
  name: string;
  passwordHash: string;
  role?: UserRole;
};

export const findUserById = async (id: string): Promise<SafeUserRecord | null> =>
  UserModel.findById(id).lean<SafeUserRecord>().exec();

export const findUserByEmail = async (email: string): Promise<SafeUserRecord | null> =>
  UserModel.findOne({ email: email.toLowerCase().trim() }).lean<SafeUserRecord>().exec();

export const findUserWithPasswordByEmail = async (
  email: string,
): Promise<UserWithPasswordRecord | null> =>
  UserModel.findOne({ email: email.toLowerCase().trim() })
    .select('+passwordHash')
    .lean<UserWithPasswordRecord>()
    .exec();

export const createUser = async (input: CreateUserInput): Promise<SafeUserRecord> => {
  const created = await UserModel.create({
    email: input.email.toLowerCase().trim(),
    name: input.name.trim(),
    passwordHash: input.passwordHash,
    role: input.role ?? UserRole.USER,
    isActive: true,
  });

  return {
    _id: created._id,
    email: created.email,
    name: created.name,
    role: created.role,
    isActive: created.isActive,
    deactivatedAt: created.deactivatedAt,
    lastLoginAt: created.lastLoginAt,
    createdAt: created.createdAt,
    updatedAt: created.updatedAt,
  };
};

export const updateLastLogin = async (id: string): Promise<void> => {
  await UserModel.updateOne({ _id: id }, { $set: { lastLoginAt: new Date() } }).exec();
};

export const updateUserPassword = async (id: string, passwordHash: string): Promise<void> => {
  await UserModel.updateOne({ _id: id }, { $set: { passwordHash } }).exec();
};
