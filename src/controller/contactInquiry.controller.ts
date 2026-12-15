import { CONTACT_ERROR_MESSAGES } from '../constants/contact';
import {
  listAdminInquiriesService,
  submitContactInquiryService,
  updateAdminInquiryStatusService,
} from '../service/contactInquiry.service';
import type { TypedRequest } from '../types/api';
import type { TypedNext, TypedResponse } from '../types/express';
import { AppError } from '../utils/AppError';

export const submitContactInquiry = async (
  req: TypedRequest['submitContactInquiry'],
  res: TypedResponse<'submitContactInquiry'>,
  next: TypedNext,
): Promise<void> => {
  try {
    const result = await submitContactInquiryService(req.body);
    res.status(201).json(result);
  } catch (err: unknown) {
    next(err);
  }
};

export const listAdminInquiries = async (
  req: TypedRequest['listAdminInquiries'],
  res: TypedResponse<'listAdminInquiries'>,
  next: TypedNext,
): Promise<void> => {
  try {
    if (!req.authUser) {
      throw AppError.unauthorized(CONTACT_ERROR_MESSAGES.AUTH_REQUIRED);
    }
    const result = await listAdminInquiriesService(req.query);
    res.status(200).json(result);
  } catch (err: unknown) {
    next(err);
  }
};

export const updateAdminInquiryStatus = async (
  req: TypedRequest['updateAdminInquiryStatus'],
  res: TypedResponse<'updateAdminInquiryStatus'>,
  next: TypedNext,
): Promise<void> => {
  try {
    if (!req.authUser) {
      throw AppError.unauthorized(CONTACT_ERROR_MESSAGES.AUTH_REQUIRED);
    }
    const result = await updateAdminInquiryStatusService(req.params.inquiryId, req.body);
    res.status(200).json(result);
  } catch (err: unknown) {
    next(err);
  }
};
