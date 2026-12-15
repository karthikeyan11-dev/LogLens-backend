import express from 'express';

import { CONTACT_ERROR_MESSAGES } from '../../src/constants/contact';
import { UserRole } from '../../src/constants/roles';
import {
  listAdminInquiries,
  submitContactInquiry,
  updateAdminInquiryStatus,
} from '../../src/controller/contactInquiry.controller';
import { roleRegistry } from '../../src/route';
import * as contactInquiryService from '../../src/service/contactInquiry.service';
import type { TypedRequest } from '../../src/types/api';
import type { TypedResponse } from '../../src/types/express';

jest.mock('../../src/service/contactInquiry.service');

const createRes = <
  T extends 'submitContactInquiry' | 'listAdminInquiries' | 'updateAdminInquiryStatus',
>(): {
  res: TypedResponse<T>;
  status: jest.Mock;
  json: jest.Mock;
} => {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const res = Object.assign(Object.create(express.response) as TypedResponse<T>, { status });
  return { res, status, json };
};

describe('contactInquiry controller & RBAC registry', () => {
  const sampleSummary = {
    id: '6571f1a2b3c4d5e6f7a8b9c0',
    name: 'Tester',
    email: 'tester@example.com',
    category: 'DISCUSSION' as const,
    subject: 'Question',
    message: 'How does worker concurrency work?',
    status: 'OPEN' as const,
    resolvedAt: null,
    createdAt: '2026-12-15T10:00:00.000Z',
    updatedAt: '2026-12-15T10:00:00.000Z',
  };

  it('registers SUPER_ADMIN role requirement for admin inquiry endpoints', () => {
    expect(roleRegistry.listAdminInquiries).toEqual([UserRole.SUPER_ADMIN]);
    expect(roleRegistry.updateAdminInquiryStatus).toEqual([UserRole.SUPER_ADMIN]);
    expect(roleRegistry.submitContactInquiry).toBeUndefined();
  });

  it('submitContactInquiry returns 201 and forwards service errors', async () => {
    jest
      .mocked(contactInquiryService.submitContactInquiryService)
      .mockResolvedValueOnce(sampleSummary);

    const { res, status, json } = createRes<'submitContactInquiry'>();
    const next = jest.fn();

    await submitContactInquiry(
      {
        body: {
          name: 'Tester',
          email: 'tester@example.com',
          category: 'DISCUSSION',
          subject: 'Question',
          message: 'How does worker concurrency work?',
        },
      } as TypedRequest['submitContactInquiry'],
      res,
      next,
    );

    expect(status).toHaveBeenCalledWith(201);
    expect(json).toHaveBeenCalledWith(sampleSummary);

    const err = new Error('validation failed');
    jest.mocked(contactInquiryService.submitContactInquiryService).mockRejectedValueOnce(err);
    await submitContactInquiry(
      {
        body: {
          name: 'Tester',
          email: 'tester@example.com',
          category: 'DISCUSSION',
          subject: 'Question',
          message: 'How does worker concurrency work?',
        },
      } as TypedRequest['submitContactInquiry'],
      res,
      next,
    );
    expect(next).toHaveBeenCalledWith(err);
  });

  it('listAdminInquiries returns 200 and handles missing authUser', async () => {
    const payload = { items: [sampleSummary], page: 1, limit: 20, total: 1, totalPages: 1 };
    jest.mocked(contactInquiryService.listAdminInquiriesService).mockResolvedValueOnce(payload);

    const { res, status, json } = createRes<'listAdminInquiries'>();
    const next = jest.fn();

    await listAdminInquiries(
      { authUser: { id: 'admin-1' }, query: {} } as TypedRequest['listAdminInquiries'],
      res,
      next,
    );
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(payload);

    await listAdminInquiries({ query: {} } as TypedRequest['listAdminInquiries'], res, next);
    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 401, message: CONTACT_ERROR_MESSAGES.AUTH_REQUIRED }),
    );
  });

  it('updateAdminInquiryStatus returns 200 and handles missing authUser', async () => {
    const resolvedSummary = { ...sampleSummary, status: 'RESOLVED' as const };
    jest
      .mocked(contactInquiryService.updateAdminInquiryStatusService)
      .mockResolvedValueOnce(resolvedSummary);

    const { res, status, json } = createRes<'updateAdminInquiryStatus'>();
    const next = jest.fn();

    await updateAdminInquiryStatus(
      {
        authUser: { id: 'admin-1' },
        params: { inquiryId: sampleSummary.id },
        body: { status: 'RESOLVED' },
      } as TypedRequest['updateAdminInquiryStatus'],
      res,
      next,
    );
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith(resolvedSummary);

    await updateAdminInquiryStatus(
      {
        params: { inquiryId: sampleSummary.id },
        body: { status: 'RESOLVED' },
      } as TypedRequest['updateAdminInquiryStatus'],
      res,
      next,
    );
    expect(next).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 401, message: CONTACT_ERROR_MESSAGES.AUTH_REQUIRED }),
    );
  });
});
