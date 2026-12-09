import { HttpException, HttpStatus } from '@nestjs/common';
import { DefaultMessage, ErrorCode } from './error-codes';

export interface FieldError {
  field: string;
  message: string;
}

export interface InsufficientItem {
  materialId: number;
  materialName: string;
  requestedQty: number;
  available: number;
}

export interface ErrorBody {
  error: {
    code: ErrorCode;
    message: string;
    details?: FieldError[];
    items?: InsufficientItem[];
  };
}

/**
 * The only exception type services throw. Its response body is already in the
 * contract format `{ error: { code, message, details?, items? } }`.
 */
export class AppException extends HttpException {
  constructor(
    status: number,
    code: ErrorCode,
    message?: string,
    extra?: Omit<ErrorBody['error'], 'code' | 'message'>,
  ) {
    const body: ErrorBody = { error: { code, message: message ?? DefaultMessage[code], ...extra } };
    super(body, status);
    this.message = body.error.message;
  }

  get body(): ErrorBody {
    return this.getResponse() as ErrorBody;
  }

  static validation(details: FieldError[], message?: string) {
    return new AppException(HttpStatus.BAD_REQUEST, ErrorCode.VALIDATION_ERROR, message, {
      details,
    });
  }

  static field(field: string, message: string) {
    return AppException.validation([{ field, message }]);
  }

  static unauthorized(message?: string) {
    return new AppException(HttpStatus.UNAUTHORIZED, ErrorCode.UNAUTHORIZED, message);
  }

  static invalidCredentials() {
    return new AppException(HttpStatus.UNAUTHORIZED, ErrorCode.INVALID_CREDENTIALS);
  }

  static forbidden(message?: string) {
    return new AppException(HttpStatus.FORBIDDEN, ErrorCode.FORBIDDEN, message);
  }

  static notFound(message?: string) {
    return new AppException(HttpStatus.NOT_FOUND, ErrorCode.NOT_FOUND, message);
  }

  static invalidTransition(message: string) {
    return new AppException(HttpStatus.CONFLICT, ErrorCode.INVALID_STATUS_TRANSITION, message);
  }

  static insufficientAvailable(items: InsufficientItem[], message?: string) {
    return new AppException(HttpStatus.CONFLICT, ErrorCode.INSUFFICIENT_AVAILABLE, message, {
      items,
    });
  }
}
