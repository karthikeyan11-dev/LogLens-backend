export enum ContactCategory {
  DISCUSSION = 'DISCUSSION',
  BUG_REPORT = 'BUG_REPORT',
}

export enum ContactStatus {
  OPEN = 'OPEN',
  IN_REVIEW = 'IN_REVIEW',
  RESOLVED = 'RESOLVED',
}

export const ALLOWED_CONTACT_STATUS_TRANSITIONS: Record<ContactStatus, readonly ContactStatus[]> = {
  [ContactStatus.OPEN]: [ContactStatus.IN_REVIEW, ContactStatus.RESOLVED],
  [ContactStatus.IN_REVIEW]: [ContactStatus.RESOLVED],
  [ContactStatus.RESOLVED]: [],
};

export const CONTACT_INQUIRY_LIMITS = {
  NAME_MIN: 2,
  NAME_MAX: 100,
  EMAIL_MIN: 5,
  EMAIL_MAX: 254,
  SUBJECT_MIN: 3,
  SUBJECT_MAX: 150,
  MESSAGE_MIN: 10,
  MESSAGE_MAX: 2000,
} as const;

export const ADMIN_INQUIRIES_DEFAULT_PAGE = 1;
export const ADMIN_INQUIRIES_DEFAULT_LIMIT = 20;
export const ADMIN_INQUIRIES_ALLOWED_LIMITS = [10, 20, 50] as const;

export const CONTACT_ERROR_MESSAGES = {
  AUTH_REQUIRED: 'Authentication required',
  INQUIRY_NOT_FOUND: 'Inquiry not found',
  INVALID_STATUS_TRANSITION: 'Cannot downgrade or modify a finalized inquiry status',
  INVALID_LIMIT: 'Invalid pagination limit; allowed values are 10, 20, or 50',
  INVALID_INPUT: 'Name, email, subject, and message must not be empty',
} as const;
