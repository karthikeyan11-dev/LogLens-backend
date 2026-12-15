import { LogSeverity } from '../../src/constants/log';
import { computeErrorFingerprint, normalizeLogMessage } from '../../src/utils/logNormalization';

describe('logNormalization', () => {
  it('normalizes clearly dynamic tokens so equivalent errors share a fingerprint', () => {
    const msgA =
      '2026-12-13T10:00:00.123Z Failed requestId=req_abc123 for user 550e8400-e29b-41d4-a716-446655440000 from 10.24.1.8:5432 doc 507f1f77bcf86cd799439011';
    const msgB =
      '2026-12-14T11:22:33Z Failed requestId=req_xyz999 for user 123e4567-e89b-12d3-a456-426614174000 from 192.168.0.42:5432 doc 64b2f0e1a2c3d4e5f6071829';

    const normA = normalizeLogMessage(msgA);
    const normB = normalizeLogMessage(msgB);

    expect(normA).toBe(
      '<timestamp> Failed requestId=<id> for user <uuid> from <ip>:5432 doc <hex_id>',
    );
    expect(normA).toBe(normB);
    expect(computeErrorFingerprint(LogSeverity.ERROR, normA)).toBe(
      computeErrorFingerprint(LogSeverity.ERROR, normB),
    );
  });

  it('normalizes IPv6 addresses and labeled trace/correlation IDs', () => {
    const norm = normalizeLogMessage(
      'Connection dropped from 2001:0db8:85a3:0000:0000:8a2e:0370:7334 trace_id: tr-99182',
    );
    expect(norm).toBe('Connection dropped from <ip> trace_id:<id>');
  });

  it('preserves HTTP status codes, database error codes, and port numbers to avoid collisions', () => {
    const err404 = normalizeLogMessage('Upstream returned HTTP 404 on port 8080');
    const err500 = normalizeLogMessage('Upstream returned HTTP 500 on port 8080');
    expect(err404).toContain('404');
    expect(err404).toContain('8080');
    expect(computeErrorFingerprint(LogSeverity.ERROR, err404)).not.toBe(
      computeErrorFingerprint(LogSeverity.ERROR, err500),
    );

    const dbDup = normalizeLogMessage('Database error E11000 SQLSTATE 23505 on :5432');
    const dbConn = normalizeLogMessage('Database error E11001 SQLSTATE 08006 on :5433');
    expect(dbDup).toContain('E11000');
    expect(dbDup).toContain('23505');
    expect(dbDup).toContain(':5432');
    expect(computeErrorFingerprint(LogSeverity.ERROR, dbDup)).not.toBe(
      computeErrorFingerprint(LogSeverity.ERROR, dbConn),
    );
  });

  it('includes severity in fingerprint generation', () => {
    const normalized = normalizeLogMessage('Disk queue threshold reached');
    expect(computeErrorFingerprint(LogSeverity.ERROR, normalized)).not.toBe(
      computeErrorFingerprint(LogSeverity.WARN, normalized),
    );
  });
});
