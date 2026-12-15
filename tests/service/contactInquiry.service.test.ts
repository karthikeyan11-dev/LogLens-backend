import { Types } from 'mongoose';

import {
  CONTACT_ERROR_MESSAGES,
  ContactCategory,
  ContactStatus,
} from '../../src/constants/contact';
import type { ListAdminInquiriesQueryDto } from '../../src/dto/contact/contact.dto';
import * as contactInquiryRepo from '../../src/repo/contactInquiry.repo';
import {
  listAdminInquiriesService,
  submitContactInquiryService,
  updateAdminInquiryStatusService,
} from '../../src/service/contactInquiry.service';

jest.mock('../../src/repo/contactInquiry.repo');

describe('contactInquiry service', () => {
  const id = new Types.ObjectId();
  const now = new Date('2026-12-15T10:00:00.000Z');

  const baseInquiry: contactInquiryRepo.ContactInquiryRecord = {
    _id: id,
    name: 'Sam Tester',
    email: 'sam@example.com',
    category: ContactCategory.BUG_REPORT,
    subject: 'UI alignment bug',
    message: 'I found a bug in the mobile header layout.',
    status: ContactStatus.OPEN,
    resolvedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('submitContactInquiryService trims, normalizes email, and rejects whitespace-only fields', async () => {
    jest.mocked(contactInquiryRepo.createContactInquiry).mockResolvedValueOnce(baseInquiry);

    const created = await submitContactInquiryService({
      name: '  Sam Tester  ',
      email: '  SAM@EXAMPLE.COM ',
      category: 'BUG_REPORT',
      subject: '  UI alignment bug  ',
      message: '  I found a bug in the mobile header layout.  ',
    });

    expect(contactInquiryRepo.createContactInquiry).toHaveBeenCalledWith({
      name: 'Sam Tester',
      email: 'sam@example.com',
      category: ContactCategory.BUG_REPORT,
      subject: 'UI alignment bug',
      message: 'I found a bug in the mobile header layout.',
    });
    expect(created.id).toBe(id.toString());

    await expect(
      submitContactInquiryService({
        name: '   ',
        email: 'sam@example.com',
        category: 'DISCUSSION',
        subject: 'Valid Subject',
        message: 'Valid detailed inquiry message.',
      }),
    ).rejects.toMatchObject({ statusCode: 400, message: CONTACT_ERROR_MESSAGES.INVALID_INPUT });
  });

  it('listAdminInquiriesService validates limits, applies defaults/filters, and computes totalPages', async () => {
    jest.mocked(contactInquiryRepo.findAdminInquiries).mockResolvedValueOnce({
      items: [baseInquiry],
      total: 25,
    });

    const res = await listAdminInquiriesService({
      category: 'BUG_REPORT',
      status: 'OPEN',
      search: 'alignment',
    });
    expect(res.page).toBe(1);
    expect(res.limit).toBe(20);
    expect(res.totalPages).toBe(2);

    jest.mocked(contactInquiryRepo.findAdminInquiries).mockResolvedValueOnce({
      items: [],
      total: 0,
    });
    const empty = await listAdminInquiriesService({ page: 1, limit: 10 });
    expect(empty.totalPages).toBe(0);

    const invalidQuery: ListAdminInquiriesQueryDto = { limit: 10 };
    Object.assign(invalidQuery, { limit: 30 });
    await expect(listAdminInquiriesService(invalidQuery)).rejects.toMatchObject({
      statusCode: 400,
      message: CONTACT_ERROR_MESSAGES.INVALID_LIMIT,
    });
  });

  it('updateAdminInquiryStatusService enforces forward-only transitions and throws 404/409 appropriately', async () => {
    jest.mocked(contactInquiryRepo.findContactInquiryById).mockResolvedValueOnce(baseInquiry);
    jest.mocked(contactInquiryRepo.updateContactInquiryStatus).mockResolvedValueOnce({
      ...baseInquiry,
      status: ContactStatus.IN_REVIEW,
      resolvedAt: null,
    });

    const inReview = await updateAdminInquiryStatusService(id.toString(), { status: 'IN_REVIEW' });
    expect(inReview.status).toBe(ContactStatus.IN_REVIEW);

    jest.mocked(contactInquiryRepo.findContactInquiryById).mockResolvedValueOnce({
      ...baseInquiry,
      status: ContactStatus.IN_REVIEW,
    });
    jest.mocked(contactInquiryRepo.updateContactInquiryStatus).mockResolvedValueOnce({
      ...baseInquiry,
      status: ContactStatus.RESOLVED,
      resolvedAt: now,
    });

    const resolved = await updateAdminInquiryStatusService(id.toString(), { status: 'RESOLVED' });
    expect(resolved.status).toBe(ContactStatus.RESOLVED);
    expect(resolved.resolvedAt).toBe(now.toISOString());

    // Reject downgrade IN_REVIEW -> OPEN
    jest.mocked(contactInquiryRepo.findContactInquiryById).mockResolvedValueOnce({
      ...baseInquiry,
      status: ContactStatus.IN_REVIEW,
    });
    await expect(
      updateAdminInquiryStatusService(id.toString(), { status: 'OPEN' }),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: CONTACT_ERROR_MESSAGES.INVALID_STATUS_TRANSITION,
    });

    // Reject modifying RESOLVED -> IN_REVIEW
    jest.mocked(contactInquiryRepo.findContactInquiryById).mockResolvedValueOnce({
      ...baseInquiry,
      status: ContactStatus.RESOLVED,
      resolvedAt: now,
    });
    await expect(
      updateAdminInquiryStatusService(id.toString(), { status: 'IN_REVIEW' }),
    ).rejects.toMatchObject({
      statusCode: 409,
      message: CONTACT_ERROR_MESSAGES.INVALID_STATUS_TRANSITION,
    });

    // 404 when inquiry does not exist on lookup
    jest.mocked(contactInquiryRepo.findContactInquiryById).mockResolvedValueOnce(null);
    await expect(
      updateAdminInquiryStatusService(id.toString(), { status: 'IN_REVIEW' }),
    ).rejects.toMatchObject({
      statusCode: 404,
      message: CONTACT_ERROR_MESSAGES.INQUIRY_NOT_FOUND,
    });

    // 404 when update returns null concurrently
    jest.mocked(contactInquiryRepo.findContactInquiryById).mockResolvedValueOnce(baseInquiry);
    jest.mocked(contactInquiryRepo.updateContactInquiryStatus).mockResolvedValueOnce(null);
    await expect(
      updateAdminInquiryStatusService(id.toString(), { status: 'IN_REVIEW' }),
    ).rejects.toMatchObject({
      statusCode: 404,
      message: CONTACT_ERROR_MESSAGES.INQUIRY_NOT_FOUND,
    });
  });
});
