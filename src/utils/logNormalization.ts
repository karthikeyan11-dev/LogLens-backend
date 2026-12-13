import { createHash } from 'node:crypto';

import type { LogSeverity } from '../constants/log';

const UUID_PATTERN = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi;
const ISO_TIMESTAMP_PATTERN =
  /\b\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:?\d{2})?\b/g;
const IPV4_PATTERN =
  /\b(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\b/g;
const IPV6_PATTERN = /(?<![:\w])(?:[0-9a-f]{0,4}:){2,7}[0-9a-f]{1,4}(?![:\w])/gi;
const LONG_HEX_ID_PATTERN = /\b[0-9a-f]{16,64}\b/gi;
const LABELED_DYNAMIC_ID_PATTERN =
  /\b(request_?id|req_?id|trace_?id|span_?id|correlation_?id|session_?id|job_?id|tx_?id|transaction_?id)\s*([=:])\s*['"]?[A-Za-z0-9._-]+['"]?/gi;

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
