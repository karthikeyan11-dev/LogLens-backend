import { EMAIL_QUEUE_NAME, LOG_PROCESSING_QUEUE_NAME } from '../../src/constants/queue';
import { closeEmailQueue, getEmailQueue } from '../../src/queue/email.queue';
import {
  closeLogProcessingQueue,
  getLogProcessingQueue,
} from '../../src/queue/logProcessing.queue';

const mockQueue = jest.fn();

jest.mock('bullmq', () => ({
  get Queue() {
    return mockQueue;
  },
}));

jest.mock('../../src/config/redis', () => ({
  createBullConnection: () => ({}),
}));

describe('BullMQ queues', () => {
  beforeEach(async () => {
    await closeEmailQueue();
    await closeLogProcessingQueue();
    jest.clearAllMocks();
  });

  it('creates, caches, and closes emailQueue and logProcessingQueue', async () => {
    const closeMock = jest.fn().mockResolvedValue(undefined);
    mockQueue.mockImplementation(() => ({ close: closeMock }));

    const emailQ = getEmailQueue();
    expect(getEmailQueue()).toBe(emailQ);
    expect(mockQueue).toHaveBeenCalledWith(EMAIL_QUEUE_NAME, expect.any(Object));

    const logQ = getLogProcessingQueue();
    expect(getLogProcessingQueue()).toBe(logQ);
    expect(mockQueue).toHaveBeenCalledWith(LOG_PROCESSING_QUEUE_NAME, expect.any(Object));

    await closeEmailQueue();
    await closeEmailQueue();
    await closeLogProcessingQueue();
    await closeLogProcessingQueue();
    expect(closeMock).toHaveBeenCalledTimes(2);
  });
});
