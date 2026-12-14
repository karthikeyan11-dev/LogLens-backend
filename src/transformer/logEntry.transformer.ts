import type { LogEntryDto } from '../dto/logs/log.dto';
import type { LogEntryRecord } from '../repo/logEntry.repo';

export const toLogEntryDto = (doc: LogEntryRecord): LogEntryDto => ({
  id: doc._id.toString(),
  logFileId: doc.logFileId.toString(),
  lineNumber: doc.lineNumber,
  endLineNumber: doc.endLineNumber,
  timestamp: doc.timestamp ? doc.timestamp.toISOString() : null,
  severity: doc.severity,
  rawSeverity: doc.rawSeverity,
  message: doc.message,
  rawContent: doc.rawContent,
  logger: doc.logger,
  thread: doc.thread,
  normalizedMessage: doc.normalizedMessage,
  fingerprint: doc.fingerprint,
  isMalformed: doc.isMalformed,
  parseErrorReason: doc.parseErrorReason,
  createdAt: doc.createdAt.toISOString(),
});
