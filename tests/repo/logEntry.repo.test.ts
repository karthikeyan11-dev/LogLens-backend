import { LogSeverity } from '../../src/constants/log';
import { LogEntryModel } from '../../src/model/logEntry.model';
import { insertLogEntriesBatch } from '../../src/repo/logEntry.repo';
import type { ParsedLogEntryInput } from '../../src/service/logParser.service';

describe('logEntry.repo', () => {
  const sampleEntry: ParsedLogEntryInput = {
    lineNumber: 1,
    endLineNumber: 1,
    timestamp: null,
    severity: LogSeverity.INFO,
    rawSeverity: 'INFO',
    message: 'Started',
    rawContent: 'INFO Started',
    logger: null,
    thread: null,
    normalizedMessage: null,
    fingerprint: null,
    isMalformed: false,
    parseErrorReason: null,
  };

  it('skips insertMany for empty arrays and batches non-empty entries', async () => {
    const insertSpy = jest.spyOn(LogEntryModel, 'insertMany').mockResolvedValue([] as never);

    await insertLogEntriesBatch('file-1', 'owner-1', []);
    expect(insertSpy).not.toHaveBeenCalled();

    await insertLogEntriesBatch('file-1', 'owner-1', [sampleEntry, sampleEntry, sampleEntry], 2);
    expect(insertSpy).toHaveBeenCalledTimes(2);
    expect(insertSpy).toHaveBeenNthCalledWith(
      1,
      expect.arrayContaining([
        expect.objectContaining({ logFileId: 'file-1', ownerId: 'owner-1' }),
      ]),
      { ordered: false },
    );
  });
});
