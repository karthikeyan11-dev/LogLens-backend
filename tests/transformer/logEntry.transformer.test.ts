import { Types } from 'mongoose';

import { LogSeverity } from '../../src/constants/log';
import type { LogEntryRecord } from '../../src/repo/logEntry.repo';
import { toLogEntryDto } from '../../src/transformer/logEntry.transformer';

describe('logEntry.transformer', () => {
  it('maps LogEntryRecord with and without timestamp to LogEntryDto', () => {
    const id = new Types.ObjectId();
    const logFileId = new Types.ObjectId();
    const ownerId = new Types.ObjectId();
    const now = new Date('2026-12-13T10:00:00.000Z');

    const record: LogEntryRecord = {
      _id: id,
      logFileId,
      ownerId,
      lineNumber: 1,
      endLineNumber: 2,
      timestamp: now,
      severity: LogSeverity.ERROR,
      rawSeverity: 'ERROR',
      message: 'Boom',
      rawContent: 'ERROR Boom\n  at stack',
      logger: 'api',
      thread: 'main',
      normalizedMessage: 'Boom',
      fingerprint: 'abc123',
      isMalformed: false,
      parseErrorReason: null,
      createdAt: now,
    };

    expect(toLogEntryDto(record)).toEqual({
      id: id.toString(),
      logFileId: logFileId.toString(),
      lineNumber: 1,
      endLineNumber: 2,
      timestamp: '2026-12-13T10:00:00.000Z',
      severity: LogSeverity.ERROR,
      rawSeverity: 'ERROR',
      message: 'Boom',
      rawContent: 'ERROR Boom\n  at stack',
      logger: 'api',
      thread: 'main',
      normalizedMessage: 'Boom',
      fingerprint: 'abc123',
      isMalformed: false,
      parseErrorReason: null,
      createdAt: '2026-12-13T10:00:00.000Z',
    });

    expect(toLogEntryDto({ ...record, timestamp: null }).timestamp).toBeNull();
  });
});
