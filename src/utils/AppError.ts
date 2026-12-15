export class AppError extends Error {
  public readonly statusCode: number;
  public readonly errors: string[];

  constructor(statusCode: number, message: string, errors: string[] = []) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.errors = errors;
    Object.setPrototypeOf(this, new.target.prototype);
  }

  public static badRequest(message: string, errors: string[] = []): AppError {
    return new AppError(400, message, errors);
  }

  public static unauthorized(message = 'Unauthorized'): AppError {
    return new AppError(401, message);
  }

  public static forbidden(message = 'Forbidden'): AppError {
    return new AppError(403, message);
  }

  public static notFound(message = 'Not found'): AppError {
    return new AppError(404, message);
  }

  public static conflict(message = 'Conflict'): AppError {
    return new AppError(409, message);
  }

  public static payloadTooLarge(message = 'Payload too large'): AppError {
    return new AppError(413, message);
  }

  public static unsupportedMediaType(message = 'Unsupported media type'): AppError {
    return new AppError(415, message);
  }

  public static tooManyRequests(message = 'Too many requests'): AppError {
    return new AppError(429, message);
  }
}
