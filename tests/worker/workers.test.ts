import { Worker } from 'bullmq';

import * as redisConfig from '../../src/config/redis';
import { EMAIL_QUEUE_NAME, LOG_PROCESSING_QUEUE_NAME } from '../../src/constants/queue';
import * as emailService from '../../src/service/email.service';
import * as logFileService from '../../src/service/logFile.service';
import { logger } from '../../src/utils/logger';
import { startEmailWorker } from '../../src/worker/email.worker';
import { startLogProcessingWorker } from '../../src/worker/logProcessing.worker';

jest.mock('bullmq');
jest.mock('../../src/service/email.service');
jest.mock('../../src/service/logFile.service');

describe('BullMQ workers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(redisConfig, 'createBullConnection').mockReturnValue({} as never);
  });

  it('startEmailWorker processes email jobs and logs completed/failed events', async () => {
    let processorFn: ((job: unknown) => Promise<void>) | undefined;
    const handlers: Record<string, ((...args: unknown[]) => void) | undefined> = {};

    (Worker as unknown as jest.Mock).mockImplementationOnce(
      (_name: string, processor: (job: unknown) => Promise<void>) => {
        processorFn = processor;
        return {
          on: jest.fn((event: string, fn: (...args: unknown[]) => void) => {
            handlers[event] = fn;
          }),
        };
      },
    );

    const infoSpy = jest.spyOn(logger, 'info').mockImplementation(() => undefined);
    const errorSpy = jest.spyOn(logger, 'error').mockImplementation(() => undefined);
    jest.mocked(emailService.sendEmailDirect).mockResolvedValueOnce();

    startEmailWorker();
    expect(Worker).toHaveBeenCalledWith(EMAIL_QUEUE_NAME, expect.any(Function), expect.any(Object));

    await processorFn?.({
      data: { to: 'a@b.com', toName: 'A', subject: 'Hi', html: '<p>Hi</p>' },
    });
    expect(emailService.sendEmailDirect).toHaveBeenCalledWith('a@b.com', 'A', 'Hi', '<p>Hi</p>');

    handlers.completed?.({ id: 'j1', data: { to: 'a@b.com', subject: 'Hi' } });
    expect(infoSpy).toHaveBeenCalled();

    const err = new Error('smtp failed');
    handlers.failed?.({ id: 'j1', data: { to: 'a@b.com' } }, err);
    handlers.failed?.(undefined, err);
    expect(errorSpy).toHaveBeenCalledTimes(2);
  });

  it('startLogProcessingWorker processes log jobs and logs completed/failed events', async () => {
    let processorFn: ((job: unknown) => Promise<void>) | undefined;
    const handlers: Record<string, ((...args: unknown[]) => void) | undefined> = {};

    (Worker as unknown as jest.Mock).mockImplementationOnce(
      (_name: string, processor: (job: unknown) => Promise<void>) => {
        processorFn = processor;
        return {
          on: jest.fn((event: string, fn: (...args: unknown[]) => void) => {
            handlers[event] = fn;
          }),
        };
      },
    );

    const infoSpy = jest.spyOn(logger, 'info').mockImplementation(() => undefined);
    const errorSpy = jest.spyOn(logger, 'error').mockImplementation(() => undefined);
    jest.mocked(logFileService.processQueuedLogFileService).mockResolvedValueOnce();

    startLogProcessingWorker();
    expect(Worker).toHaveBeenCalledWith(
      LOG_PROCESSING_QUEUE_NAME,
      expect.any(Function),
      expect.any(Object),
    );

    const jobData = {
      logFileId: 'f1',
      ownerId: 'u1',
      storagePath: 'logs/f1-app.log',
      originalFilename: 'app.log',
    };
    await processorFn?.({ data: jobData, attemptsMade: 0, opts: {} });
    expect(logFileService.processQueuedLogFileService).toHaveBeenCalledWith(jobData, true);

    await processorFn?.({ data: jobData, attemptsMade: 0, opts: { attempts: 3 } });
    expect(logFileService.processQueuedLogFileService).toHaveBeenLastCalledWith(jobData, false);

    await processorFn?.({ data: jobData, attemptsMade: 2, opts: { attempts: 3 } });
    expect(logFileService.processQueuedLogFileService).toHaveBeenLastCalledWith(jobData, true);

    handlers.completed?.({ id: 'j2', data: jobData });
    expect(infoSpy).toHaveBeenCalled();

    const err = new Error('parse boom');
    handlers.failed?.({ id: 'j2', data: jobData }, err);
    handlers.failed?.(undefined, err);
    expect(errorSpy).toHaveBeenCalledTimes(2);
  });
});
