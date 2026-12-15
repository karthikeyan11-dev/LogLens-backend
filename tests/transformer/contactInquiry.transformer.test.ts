import { Types } from 'mongoose';

import { ContactCategory, ContactStatus } from '../../src/constants/contact';
import type { ContactInquiryRecord } from '../../src/repo/contactInquiry.repo';
import { toContactInquirySummaryDto } from '../../src/transformer/contactInquiry.transformer';

describe('contactInquiry transformer', () => {
  it('maps ContactInquiry entity with and without resolvedAt to ContactInquirySummaryDto', () => {
    const id = new Types.ObjectId();
    const now = new Date('2026-12-15T10:00:00.000Z');

    const openInquiry: ContactInquiryRecord = {
      _id: id,
      name: 'Alex',
      email: 'alex@example.com',
      category: ContactCategory.DISCUSSION,
      subject: 'Retention question',
      message: 'How long are files retained in Redis?',
      status: ContactStatus.OPEN,
      resolvedAt: null,
      createdAt: now,
      updatedAt: now,
    };

    expect(toContactInquirySummaryDto(openInquiry)).toEqual({
      id: id.toString(),
      name: 'Alex',
      email: 'alex@example.com',
      category: ContactCategory.DISCUSSION,
      subject: 'Retention question',
      message: 'How long are files retained in Redis?',
      status: ContactStatus.OPEN,
      resolvedAt: null,
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    });

    const resolvedAt = new Date('2026-12-15T12:00:00.000Z');
    const resolvedDto = toContactInquirySummaryDto({
      ...openInquiry,
      status: ContactStatus.RESOLVED,
      resolvedAt,
    });
    expect(resolvedDto.resolvedAt).toBe(resolvedAt.toISOString());
  });
});
