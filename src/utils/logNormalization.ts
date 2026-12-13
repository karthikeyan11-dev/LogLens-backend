import { createHash } from 'node:crypto';

import type { LogSeverity } from '../constants/log';
import {
  IPV4_PATTERN,
  IPV6_PATTERN,
  ISO_TIMESTAMP_PATTERN,
  LABELED_DYNAMIC_ID_PATTERN,
  LONG_HEX_ID_PATTERN,
  UUID_PATTERN,
} from '../constants/logParser';

/**
 * Conservatively normalizes clearly dynamic tokens (UUIDs, timestamps, IPs,
 * long hex IDs, and labeled request/trace IDs) while preserving meaningful values
 * such as HTTP status codes, database error codes, and port numbers.
 */
export const normalizeLogMessage = (message: string): string =>
  message
    .replace(ISO_TIMESTAMP_PATTERN, '<timestamp>')
    .replace(UUID_PATTERN, '<uuid>')
    .replace(IPV4_PATTERN, '<ip>')
    .replace(IPV6_PATTERN, '<ip>')
    .replace(LABELED_DYNAMIC_ID_PATTERN, '$1$2<id>')
    .replace(LONG_HEX_ID_PATTERN, '<hex_id>')
    .replace(/\s+/g, ' ')
    .trim();

/**
 * Generates a deterministic SHA-256 fingerprint from severity and normalized message.
 * Note: matching fingerprints indicate similar normalized messages, not proof of the same root cause.
 */
export const computeErrorFingerprint = (severity: LogSeverity, normalizedMessage: string): string =>
  createHash('sha256').update(`${severity}:${normalizedMessage}`).digest('hex');
