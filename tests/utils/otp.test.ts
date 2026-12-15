import {
  generateOtpCode,
  generateResetToken,
  hashOtpCode,
  hashResetToken,
  verifyOtpHash,
} from '../../src/utils/otp';

describe('otp utils', () => {
  it('generates a 6-digit numeric OTP code', () => {
    const code = generateOtpCode();
    expect(code).toMatch(/^\d{6}$/);
  });

  it('hashes and verifies OTPs in constant time without false positives', () => {
    const secret = 'test-secret';
    const hash = hashOtpCode('  Dev@LogLens.dev ', '123456', secret);

    expect(verifyOtpHash('dev@loglens.dev', '123456', hash, secret)).toBe(true);
    expect(verifyOtpHash('dev@loglens.dev', '654321', hash, secret)).toBe(false);
    expect(verifyOtpHash('other@loglens.dev', '123456', hash, secret)).toBe(false);
    expect(verifyOtpHash('dev@loglens.dev', '123456', 'short-hex', secret)).toBe(false);
  });

  it('generates 256-bit reset tokens and hashes them deterministically with HMAC-SHA256', () => {
    const tokenA = generateResetToken();
    const tokenB = generateResetToken();
    expect(tokenA).toMatch(/^[0-9a-f]{64}$/);
    expect(tokenA).not.toBe(tokenB);

    const hashA1 = hashResetToken(` ${tokenA} `, 'secret-1');
    const hashA2 = hashResetToken(tokenA, 'secret-1');
    const hashB = hashResetToken(tokenB, 'secret-1');
    expect(hashA1).toMatch(/^[0-9a-f]{64}$/);
    expect(hashA1).toBe(hashA2);
    expect(hashA1).not.toBe(hashB);
  });
});
