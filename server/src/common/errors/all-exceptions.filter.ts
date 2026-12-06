import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { AppException, ErrorBody } from './app.exception';
import { DefaultMessage, ErrorCode } from './error-codes';

/** Maps an HTTP status from a framework exception to a contract error code. */
function codeForStatus(status: number): ErrorCode {
  switch (status) {
    case HttpStatus.UNAUTHORIZED:
      return ErrorCode.UNAUTHORIZED;
    case HttpStatus.FORBIDDEN:
      return ErrorCode.FORBIDDEN;
    case HttpStatus.NOT_FOUND:
      return ErrorCode.NOT_FOUND;
    case HttpStatus.CONFLICT:
      return ErrorCode.INVALID_STATUS_TRANSITION;
    default:
      return status >= 500 ? ErrorCode.INTERNAL_ERROR : ErrorCode.VALIDATION_ERROR;
  }
}

/**
 * Global filter: every error leaves the API as `{ error: { code, message, ... } }`.
 * - AppException          -> its own body
 * - Nest HttpException    -> mapped by status (unknown route => 404 NOT_FOUND, etc.)
 * - body-parser errors    -> 400 VALIDATION_ERROR (malformed JSON) / 413
 * - anything else         -> 500 INTERNAL_ERROR (logged, details hidden)
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const { status, body } = this.toErrorBody(exception);
    if (status >= 500) {
      this.logger.error(
        exception instanceof Error ? (exception.stack ?? exception.message) : String(exception),
      );
    }
    res.status(status).json(body);
  }

  toErrorBody(exception: unknown): { status: number; body: ErrorBody } {
    if (exception instanceof AppException) {
      return { status: exception.getStatus(), body: exception.body };
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const code = codeForStatus(status);
      let message = DefaultMessage[code];
      if (status === HttpStatus.PAYLOAD_TOO_LARGE) message = 'ข้อมูลที่ส่งมีขนาดใหญ่เกินไป';
      if (code === ErrorCode.VALIDATION_ERROR && this.isJsonParseError(exception)) {
        message = 'รูปแบบข้อมูล JSON ไม่ถูกต้อง';
      }
      return { status, body: { error: { code, message } } };
    }
    // Raw body-parser errors (if they ever bypass Nest's wrapping)
    const raw = exception as { status?: number; statusCode?: number; type?: string } | null;
    const rawStatus = raw?.status ?? raw?.statusCode;
    if (typeof rawStatus === 'number' && rawStatus >= 400 && rawStatus < 500) {
      const code = codeForStatus(rawStatus);
      const message =
        raw?.type === 'entity.parse.failed' ? 'รูปแบบข้อมูล JSON ไม่ถูกต้อง' : DefaultMessage[code];
      return { status: rawStatus, body: { error: { code, message } } };
    }
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      body: { error: { code: ErrorCode.INTERNAL_ERROR, message: DefaultMessage.INTERNAL_ERROR } },
    };
  }

  private isJsonParseError(exception: HttpException): boolean {
    const cause = (exception as { cause?: { type?: string } }).cause;
    const res = exception.getResponse();
    const text = typeof res === 'string' ? res : JSON.stringify(res);
    return cause?.type === 'entity.parse.failed' || /JSON/i.test(text);
  }
}
