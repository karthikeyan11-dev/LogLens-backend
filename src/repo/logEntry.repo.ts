import { LogEntryModel } from '../model/logEntry.model';
import type { ParsedLogEntryInput } from '../service/logParser.service';

const DEFAULT_BATCH_SIZE = 1000;

export const insertLogEntriesBatch = async (
  logFileId: string,
  ownerId: string,
  entries: readonly ParsedLogEntryInput[],
  batchSize: number = DEFAULT_BATCH_SIZE,
): Promise<void> => {
  if (entries.length === 0) {
    return;
  }

  for (let offset = 0; offset < entries.length; offset += batchSize) {
    const chunk = entries.slice(offset, offset + batchSize).map((entry) => ({
      ...entry,
      logFileId,
      ownerId,
    }));
    await LogEntryModel.insertMany(chunk, { ordered: false });
  }
};
