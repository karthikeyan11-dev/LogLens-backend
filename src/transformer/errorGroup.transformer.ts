import type { ErrorGroupDto } from '../dto/logs/log.dto';
import type { ErrorGroupRecord } from '../repo/errorGroup.repo';

export const toErrorGroupDto = (doc: ErrorGroupRecord): ErrorGroupDto => ({
  id: doc._id.toString(),
  logFileId: doc.logFileId.toString(),
  fingerprint: doc.fingerprint,
  normalizedMessage: doc.normalizedMessage,
  sampleRawMessage: doc.sampleRawMessage,
  severity: doc.severity,
  occurrenceCount: doc.occurrenceCount,
  firstSeenAt: doc.firstSeenAt ? doc.firstSeenAt.toISOString() : null,
  lastSeenAt: doc.lastSeenAt ? doc.lastSeenAt.toISOString() : null,
});
