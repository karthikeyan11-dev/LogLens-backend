import type { components, operations } from '../../types/api.generated';

export type SubmitInquiryRequestDto = components['schemas']['SubmitInquiryRequest'];
export type ContactInquirySummaryDto = components['schemas']['ContactInquirySummary'];
export type AdminInquiryListResponseDto = components['schemas']['AdminInquiryListResponse'];
export type UpdateInquiryStatusRequestDto = components['schemas']['UpdateInquiryStatusRequest'];
export type ListAdminInquiriesQueryDto = NonNullable<
  operations['listAdminInquiries']['parameters']['query']
>;
