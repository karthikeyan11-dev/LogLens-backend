import { generateOtpCode, hashOtpCode, verifyOtpHash } from '../../src/utils/otp';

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
});
