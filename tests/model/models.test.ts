import { Types } from 'mongoose';

import { ContactCategory, ContactStatus } from '../../src/constants/contact';
import { LogSeverity, ProcessingStatus } from '../../src/constants/log';
import { OtpPurpose } from '../../src/constants/otp';
import { UserRole } from '../../src/constants/roles';
import {
  ContactInquiry,
  ContactInquiryModel,
  ErrorGroup,
  ErrorGroupModel,
  LogEntry,
  LogEntryModel,
  LogFile,
  LogFileModel,
  Otp,
  OtpModel,
  RefreshSession,
  RefreshSessionModel,
  SeverityCounts,
  User,
  UserModel,
} from '../../src/model';

describe('Typegoose models', () => {
  it('exports all model classes and Mongoose models', () => {
    expect(User).toBeDefined();
    expect(LogFile).toBeDefined();
    expect(SeverityCounts).toBeDefined();
    expect(LogEntry).toBeDefined();
    expect(ErrorGroup).toBeDefined();
    expect(Otp).toBeDefined();
    expect(RefreshSession).toBeDefined();
    expect(RefreshSessionModel.collection.name).toBe('refresh_sessions');
    expect(ContactInquiry).toBeDefined();
    expect(ContactInquiryModel.collection.name).toBe('contactinquiries');

    const inquiry = new ContactInquiryModel({
      name: 'Alice',
      email: 'Alice@Example.com',
      category: ContactCategory.BUG_REPORT,
      subject: 'Parser issue',
      message: 'Sample bug report details here.',
    });
    expect(inquiry.status).toBe(ContactStatus.OPEN);
    expect(inquiry.resolvedAt).toBeNull();
    expect(inquiry.validateSync()).toBeUndefined();
  });
  it('configures UserModel collection, defaults, and passwordHash select: false', () => {
    expect(UserModel.collection.name).toBe('users');
    const passwordPath = UserModel.schema.path('passwordHash');
    expect(passwordPath.options.select).toBe(false);

    const user = new UserModel({
      email: 'Dev@LogLens.dev',
      name: 'Dev User',
      passwordHash: 'hashed',
    });
    expect(user.role).toBe(UserRole.USER);
    expect(user.isActive).toBe(true);
    expect(user.deactivatedAt).toBeNull();
    expect(user.deactivatedBy).toBeNull();
    expect(user.lastLoginAt).toBeNull();
    expect(user.validateSync()).toBeUndefined();
  });

  it('configures LogFileModel collection and defaults', () => {
    expect(LogFileModel.collection.name).toBe('log_files');

    const logFile = new LogFileModel({
      ownerId: new Types.ObjectId(),
      originalFilename: 'app.log',
      mimeType: 'text/plain',
      fileSizeBytes: 1024,
    });
    expect(logFile.processingStatus).toBe(ProcessingStatus.PENDING);
    expect(logFile.totalLineCount).toBe(0);
    expect(logFile.parsedEntryCount).toBe(0);
    expect(logFile.malformedLineCount).toBe(0);
    expect(logFile.severityCounts).toEqual(
      expect.objectContaining({
        error: 0,
        warn: 0,
        info: 0,
        debug: 0,
        trace: 0,
        fatal: 0,
        unknown: 0,
      }),
    );
    expect(logFile.validateSync()).toBeUndefined();
  });

  it('configures LogEntryModel collection and defaults', () => {
    expect(LogEntryModel.collection.name).toBe('log_entries');

    const entry = new LogEntryModel({
      logFileId: new Types.ObjectId(),
      ownerId: new Types.ObjectId(),
      lineNumber: 1,
      endLineNumber: 1,
      rawContent: '2026-01-01T00:00:00Z ERROR Something failed',
    });
    expect(entry.isMalformed).toBe(false);
    expect(entry.timestamp).toBeNull();
    expect(entry.severity).toBeNull();
    expect(entry.validateSync()).toBeUndefined();
  });

  it('configures ErrorGroupModel collection and validation', () => {
    expect(ErrorGroupModel.collection.name).toBe('error_groups');

    const group = new ErrorGroupModel({
      logFileId: new Types.ObjectId(),
      ownerId: new Types.ObjectId(),
      fingerprint: 'abc123',
      normalizedMessage: 'Connection to <IP> failed',
      sampleRawMessage: 'Connection to 10.0.0.1 failed',
      severity: LogSeverity.ERROR,
      occurrenceCount: 3,
    });
    expect(group.firstSeenAt).toBeNull();
    expect(group.lastSeenAt).toBeNull();
    expect(group.validateSync()).toBeUndefined();
  });

  it('configures OtpModel collection, defaults, and TTL expiration field', () => {
    expect(OtpModel.collection.name).toBe('otps');

    const otpDoc = new OtpModel({
      email: 'Dev@LogLens.dev',
      otpHash: 'hash',
      expiresAt: new Date(Date.now() + 600_000),
    });
    expect(otpDoc.purpose).toBe(OtpPurpose.PASSWORD_RESET);
    expect(otpDoc.attempts).toBe(0);
    expect(otpDoc.verifiedAt).toBeNull();
    expect(otpDoc.resetTokenHash).toBeNull();
    expect(otpDoc.resetTokenExpiresAt).toBeNull();
    expect(otpDoc.usedAt).toBeNull();
    expect(otpDoc.validateSync()).toBeUndefined();
  });
});
