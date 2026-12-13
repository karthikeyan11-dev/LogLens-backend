import type { LogFileSummaryDto } from '../dto/logs/log.dto';
import type { LogFileRecord } from '../repo/logFile.repo';

export const toLogFileSummaryDto = (doc: LogFileRecord): LogFileSummaryDto => ({
  id: doc._id.toString(),
  originalFilename: doc.originalFilename,
  mimeType: doc.mimeType,
  fileSizeBytes: doc.fileSizeBytes,
  processingStatus: doc.processingStatus,
  processingError: doc.processingError,
  totalLineCount: doc.totalLineCount,
  parsedEntryCount: doc.parsedEntryCount,
  malformedLineCount: doc.malformedLineCount,
  severityCounts: {
    error: doc.severityCounts.error,
    warn: doc.severityCounts.warn,
    info: doc.severityCounts.info,
    debug: doc.severityCounts.debug,
    trace: doc.severityCounts.trace,
    fatal: doc.severityCounts.fatal,
    unknown: doc.severityCounts.unknown,
  },
  earliestTimestamp: doc.earliestTimestamp ? doc.earliestTimestamp.toISOString() : null,
  latestTimestamp: doc.latestTimestamp ? doc.latestTimestamp.toISOString() : null,
  processedAt: doc.processedAt ? doc.processedAt.toISOString() : null,
  createdAt: doc.createdAt.toISOString(),
});
