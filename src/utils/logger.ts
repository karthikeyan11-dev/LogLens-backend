import pino from 'pino';

import { env } from '../config/env';

export const logger = pino({
  level: env.logLevel,
  ...(env.nodeEnv !== 'production' &&
    env.nodeEnv !== 'test' && {
      transport: {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:yyyy-mm-dd HH:MM:ss.l',
          ignore: 'pid,hostname',
          customColors: 'info:green,warn:yellow,error:red,fatal:bgRed,debug:blue',
        },
      },
    }),
});
