import fs from 'node:fs';
import path from 'node:path';

import cors from 'cors';
import express, { type Express, type RequestHandler } from 'express';
import * as OpenApiValidator from 'express-openapi-validator';
import yaml from 'js-yaml';
import pinoHttp from 'pino-http';
import swaggerUi from 'swagger-ui-express';

import { env } from './config/env';
import { authenticate } from './middleware/authenticate';
import { errorHandler } from './middleware/errorHandler';
import { notFound } from './middleware/notFound';
import { requestId } from './middleware/requestId';
import { requireRole } from './middleware/requireRole';
import * as handlers from './route';
import { roleRegistry } from './route';
import { logger } from './utils/logger';

type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';
type SpecOperation = { operationId?: string };
type SpecPaths = Record<string, Record<string, SpecOperation>>;

const HTTP_METHODS = new Set<HttpMethod>(['get', 'post', 'put', 'patch', 'delete']);
const API_PREFIX = '/api';
const BYTES_PER_MB = 1024 * 1024;

export const createApp = (): Express => {
  const app = express();
  const apiSpecPath = path.join(process.cwd(), 'openapi.yaml');

  app.use(
    cors({
      origin: env.corsOrigin,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-ID'],
    }),
  );
  app.use(express.json());
  app.use(requestId);
  if (env.nodeEnv !== 'test') {
    app.use(pinoHttp({ logger }));
  }

  const apiSpec = yaml.load(fs.readFileSync(apiSpecPath, 'utf-8')) as Record<string, unknown>;

  if (env.nodeEnv !== 'production') {
    app.use(`${API_PREFIX}/docs`, swaggerUi.serve, swaggerUi.setup(apiSpec));
  }

  app.use(
    API_PREFIX,
    OpenApiValidator.middleware({
      apiSpec: apiSpecPath,
      validateRequests: true,
      validateResponses: true,
      fileUploader: {
        limits: {
          fileSize: env.maxUploadSizeMb * BYTES_PER_MB,
          files: 1,
        },
      },
      validateSecurity: {
        handlers: {
          bearerAuth: async (req) => {
            await authenticate(req);
            return true;
          },
        },
      },
    }),
  );

  // Register routes from spec at startup
  const router = express.Router();
  const specPaths = (apiSpec.paths ?? {}) as SpecPaths;
  const registered: string[] = [];

  for (const [specPath, pathItem] of Object.entries(specPaths)) {
    for (const [method, operation] of Object.entries(pathItem)) {
      if (!HTTP_METHODS.has(method as HttpMethod)) continue;

      const opId = operation.operationId;
      if (!opId) {
        throw new Error(`Missing operationId for ${method.toUpperCase()} ${specPath}`);
      }

      let handler = (handlers as Record<string, unknown>)[opId];
      if (typeof handler !== 'function') {
        logger.warn(`No handler exported for operationId "${opId}". Registering 501 fallback.`);
        handler = (_req: express.Request, res: express.Response) => {
          res.status(501).json({ message: `Operation ${opId} not implemented` });
        };
      }

      const expressPath = specPath.replace(/\{(\w+)\}/g, ':$1');
      const allowedRoles = roleRegistry[opId];
      const chain: RequestHandler[] = allowedRoles
        ? [requireRole(...allowedRoles), handler as RequestHandler]
        : [handler as RequestHandler];

      router[method as HttpMethod](expressPath, ...chain);
      registered.push(`${method.toUpperCase().padEnd(7)} ${API_PREFIX}${specPath}`);
    }
  }

  logger.info('Registered OpenAPI routes:');
  for (const route of registered) {
    logger.info(`  ${route}`);
  }

  app.use(API_PREFIX, router);
  app.use(notFound);
  app.use(errorHandler);

  return app;
};
