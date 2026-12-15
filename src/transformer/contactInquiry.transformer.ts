import type { ContactInquirySummaryDto } from '../dto/contact/contact.dto';
import type { ContactInquiryRecord } from '../repo/contactInquiry.repo';

export const toContactInquirySummaryDto = (
  inquiry: ContactInquiryRecord,
): ContactInquirySummaryDto => ({
  id: inquiry._id.toString(),
  name: inquiry.name,
  email: inquiry.email,
  category: inquiry.category,
  subject: inquiry.subject,
  message: inquiry.message,
  status: inquiry.status,
  resolvedAt: inquiry.resolvedAt ? inquiry.resolvedAt.toISOString() : null,
  createdAt: inquiry.createdAt.toISOString(),
  updatedAt: inquiry.updatedAt.toISOString(),
});
