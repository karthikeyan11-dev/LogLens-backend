import { Queue } from 'bullmq';

import * as redisConfig from '../../src/config/redis';
import { EMAIL_QUEUE_NAME, LOG_PROCESSING_QUEUE_NAME } from '../../src/constants/queue';
import { closeEmailQueue, getEmailQueue } from '../../src/queue/email.queue';
import {
  closeLogProcessingQueue,
  getLogProcessingQueue,
} from '../../src/queue/logProcessing.queue';

jest.mock('bullmq');

describe('BullMQ queues', () => {
  beforeEach(async () => {
    await closeEmailQueue();
    await closeLogProcessingQueue();
    jest.clearAllMocks();
    jest.spyOn(redisConfig, 'createBullConnection').mockReturnValue({} as never);
  });

  it('creates, caches, and closes emailQueue and logProcessingQueue', async () => {
    const closeMock = jest.fn().mockResolvedValue(undefined);
    (Queue as unknown as jest.Mock).mockImplementation(() => ({ close: closeMock }));

    const emailQ = getEmailQueue();
    expect(getEmailQueue()).toBe(emailQ);
    expect(Queue).toHaveBeenCalledWith(EMAIL_QUEUE_NAME, expect.any(Object));

    const logQ = getLogProcessingQueue();
    expect(getLogProcessingQueue()).toBe(logQ);
    expect(Queue).toHaveBeenCalledWith(LOG_PROCESSING_QUEUE_NAME, expect.any(Object));

    await closeEmailQueue();
    await closeEmailQueue();
    await closeLogProcessingQueue();
    await closeLogProcessingQueue();
    expect(closeMock).toHaveBeenCalledTimes(2);
  });
});
