import {
  ADMIN_INQUIRIES_ALLOWED_LIMITS,
  ADMIN_INQUIRIES_DEFAULT_LIMIT,
  ADMIN_INQUIRIES_DEFAULT_PAGE,
  ALLOWED_CONTACT_STATUS_TRANSITIONS,
  CONTACT_ERROR_MESSAGES,
  CONTACT_INQUIRY_LIMITS,
  ContactCategory,
  ContactStatus,
} from '../constants/contact';
import type {
  AdminInquiryListResponseDto,
  ContactInquirySummaryDto,
  ListAdminInquiriesQueryDto,
  SubmitInquiryRequestDto,
  UpdateInquiryStatusRequestDto,
} from '../dto/contact/contact.dto';
import {
  createContactInquiry,
  findAdminInquiries,
  findContactInquiryById,
  updateContactInquiryStatus,
} from '../repo/contactInquiry.repo';
import { toContactInquirySummaryDto } from '../transformer/contactInquiry.transformer';
import { AppError } from '../utils/AppError';

const ALLOWED_LIMIT_SET = new Set<number>(ADMIN_INQUIRIES_ALLOWED_LIMITS);

const CATEGORY_MAP: Record<SubmitInquiryRequestDto['category'], ContactCategory> = {
  DISCUSSION: ContactCategory.DISCUSSION,
  BUG_REPORT: ContactCategory.BUG_REPORT,
};

const STATUS_MAP: Record<UpdateInquiryStatusRequestDto['status'], ContactStatus> = {
  OPEN: ContactStatus.OPEN,
  IN_REVIEW: ContactStatus.IN_REVIEW,
  RESOLVED: ContactStatus.RESOLVED,
};

export const submitContactInquiryService = async (
  body: SubmitInquiryRequestDto,
): Promise<ContactInquirySummaryDto> => {
  const name = body.name.trim();
  const email = body.email.trim().toLowerCase();
  const subject = body.subject.trim();
  const message = body.message.trim();

  if (
    name.length < CONTACT_INQUIRY_LIMITS.NAME_MIN ||
    email.length < CONTACT_INQUIRY_LIMITS.EMAIL_MIN ||
    subject.length < CONTACT_INQUIRY_LIMITS.SUBJECT_MIN ||
    message.length < CONTACT_INQUIRY_LIMITS.MESSAGE_MIN
  ) {
    throw AppError.badRequest(CONTACT_ERROR_MESSAGES.INVALID_INPUT);
  }

  const inquiry = await createContactInquiry({
    name,
    email,
    category: CATEGORY_MAP[body.category],
    subject,
    message,
  });

  return toContactInquirySummaryDto(inquiry);
};

export const listAdminInquiriesService = async (
  query: ListAdminInquiriesQueryDto,
): Promise<AdminInquiryListResponseDto> => {
  const page = query.page ?? ADMIN_INQUIRIES_DEFAULT_PAGE;
  const limit = query.limit ?? ADMIN_INQUIRIES_DEFAULT_LIMIT;

  if (!ALLOWED_LIMIT_SET.has(limit)) {
    throw AppError.badRequest(CONTACT_ERROR_MESSAGES.INVALID_LIMIT);
  }

  const category = query.category !== undefined ? CATEGORY_MAP[query.category] : undefined;
  const status = query.status !== undefined ? STATUS_MAP[query.status] : undefined;

  const { items, total } = await findAdminInquiries({
    page,
    limit,
    category,
    status,
    search: query.search,
  });

  return {
    items: items.map(toContactInquirySummaryDto),
    page,
    limit,
    total,
    totalPages: total === 0 ? 0 : Math.ceil(total / limit),
  };
};

export const updateAdminInquiryStatusService = async (
  inquiryId: string,
  body: UpdateInquiryStatusRequestDto,
): Promise<ContactInquirySummaryDto> => {
  const existing = await findContactInquiryById(inquiryId);
  if (!existing) {
    throw AppError.notFound(CONTACT_ERROR_MESSAGES.INQUIRY_NOT_FOUND);
  }

  const nextStatus = STATUS_MAP[body.status];
  const allowedNext = ALLOWED_CONTACT_STATUS_TRANSITIONS[existing.status];
  if (!allowedNext.includes(nextStatus)) {
    throw AppError.conflict(CONTACT_ERROR_MESSAGES.INVALID_STATUS_TRANSITION);
  }

  const updated = await updateContactInquiryStatus(inquiryId, nextStatus);
  if (!updated) {
    throw AppError.notFound(CONTACT_ERROR_MESSAGES.INQUIRY_NOT_FOUND);
  }
  return toContactInquirySummaryDto(updated);
};
