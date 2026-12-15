import { AppError } from '../../src/utils/AppError';

describe('AppError', () => {
  it('creates errors via static factories', () => {
    const badRequest = AppError.badRequest('Invalid input', ['field is required']);
    expect(badRequest.statusCode).toBe(400);
    expect(badRequest.message).toBe('Invalid input');
    expect(badRequest.errors).toEqual(['field is required']);

    expect(AppError.badRequest('Bad').errors).toEqual([]);
    expect(AppError.unauthorized().statusCode).toBe(401);
    expect(AppError.forbidden().statusCode).toBe(403);
    expect(AppError.notFound().statusCode).toBe(404);
    expect(AppError.conflict().statusCode).toBe(409);
    expect(AppError.conflict('Duplicate email').message).toBe('Duplicate email');
    expect(AppError.payloadTooLarge().statusCode).toBe(413);
    expect(AppError.payloadTooLarge('Too big').message).toBe('Too big');
    expect(AppError.unsupportedMediaType().statusCode).toBe(415);
    expect(AppError.unsupportedMediaType('Bad type').message).toBe('Bad type');
    expect(AppError.tooManyRequests().statusCode).toBe(429);
    expect(AppError.tooManyRequests('Slow down').message).toBe('Slow down');
    expect(new AppError(422, 'Unprocessable').errors).toEqual([]);
  });
});
