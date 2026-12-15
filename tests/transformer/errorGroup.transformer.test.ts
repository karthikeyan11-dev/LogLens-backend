import { Types } from 'mongoose';

import { LogSeverity } from '../../src/constants/log';
import { toErrorGroupDto } from '../../src/transformer/errorGroup.transformer';

describe('errorGroup.transformer', () => {
  it('transforms ErrorGroupRecord with nullable and non-null timestamps', () => {
    const now = new Date('2026-12-14T10:00:00.000Z');
    const id = new Types.ObjectId();
    const logFileId = new Types.ObjectId();
    const ownerId = new Types.ObjectId();

    const withDates = toErrorGroupDto({
      _id: id,
      logFileId,
      ownerId,
      fingerprint: 'fp-1',
      normalizedMessage: 'Timeout on <ip>',
      sampleRawMessage: 'Timeout on 10.0.0.1',
      severity: LogSeverity.ERROR,
      occurrenceCount: 4,
      firstSeenAt: now,
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
    });

    expect(withDates.id).toBe(id.toString());
    expect(withDates.logFileId).toBe(logFileId.toString());
    expect(withDates.firstSeenAt).toBe(now.toISOString());
    expect(withDates.lastSeenAt).toBe(now.toISOString());

    const withoutDates = toErrorGroupDto({
      _id: id,
      logFileId,
      ownerId,
      fingerprint: 'fp-2',
      normalizedMessage: 'Disk low',
      sampleRawMessage: 'Disk low',
      severity: LogSeverity.WARN,
      occurrenceCount: 2,
      firstSeenAt: null,
      lastSeenAt: null,
      createdAt: now,
      updatedAt: now,
    });

    expect(withoutDates.firstSeenAt).toBeNull();
    expect(withoutDates.lastSeenAt).toBeNull();
  });
});
