import { Types } from 'mongoose';

import { type ContactCategory, ContactStatus } from '../constants/contact';
import { ContactInquiryModel } from '../model';
import { escapeRegex } from '../utils/pagination';

export type ContactInquiryRecord = {
  readonly _id: Types.ObjectId;
  readonly name: string;
  readonly email: string;
  readonly category: ContactCategory;
  readonly subject: string;
  readonly message: string;
  readonly status: ContactStatus;
  readonly resolvedAt?: Date | null;
  readonly createdAt: Date;
  readonly updatedAt: Date;
};

export type CreateContactInquiryInput = {
  readonly name: string;
  readonly email: string;
  readonly category: ContactCategory;
  readonly subject: string;
  readonly message: string;
};

export type FindAdminInquiriesQuery = {
  readonly page: number;
  readonly limit: number;
  readonly category?: ContactCategory | undefined;
  readonly status?: ContactStatus | undefined;
  readonly search?: string | undefined;
};

export type FindAdminInquiriesResult = {
  readonly items: ContactInquiryRecord[];
  readonly total: number;
};

export const createContactInquiry = async (
  input: CreateContactInquiryInput,
): Promise<ContactInquiryRecord> => {
  const created = await ContactInquiryModel.create({
    name: input.name,
    email: input.email,
    category: input.category,
    subject: input.subject,
    message: input.message,
    status: ContactStatus.OPEN,
    resolvedAt: null,
  });

  return created.toObject();
};

export const findAdminInquiries = async (
  query: FindAdminInquiriesQuery,
): Promise<FindAdminInquiriesResult> => {
  const filter: Record<string, unknown> = {};

  if (query.category !== undefined) {
    filter.category = query.category;
  }

  if (query.status !== undefined) {
    filter.status = query.status;
  }

  const trimmedSearch = query.search?.trim();
  if (trimmedSearch && trimmedSearch.length > 0) {
    const regex = { $regex: escapeRegex(trimmedSearch), $options: 'i' };
    filter.$or = [{ name: regex }, { email: regex }, { subject: regex }, { message: regex }];
  }

  const skip = (query.page - 1) * query.limit;

  const [items, total] = await Promise.all([
    ContactInquiryModel.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean<ContactInquiryRecord[]>()
      .exec(),
    ContactInquiryModel.countDocuments(filter).exec(),
  ]);

  return { items, total };
};

export const findContactInquiryById = async (
  inquiryId: string,
): Promise<ContactInquiryRecord | null> => {
  if (!Types.ObjectId.isValid(inquiryId)) {
    return null;
  }

  return ContactInquiryModel.findById(inquiryId).lean<ContactInquiryRecord | null>().exec();
};

export const updateContactInquiryStatus = async (
  inquiryId: string,
  status: ContactStatus,
): Promise<ContactInquiryRecord | null> => {
  if (!Types.ObjectId.isValid(inquiryId)) {
    return null;
  }

  const resolvedAt = status === ContactStatus.RESOLVED ? new Date() : null;

  return ContactInquiryModel.findByIdAndUpdate(
    inquiryId,
    { $set: { status, resolvedAt } },
    { new: true },
  )
    .lean<ContactInquiryRecord | null>()
    .exec();
};
