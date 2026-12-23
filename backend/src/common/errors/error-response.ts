import { HttpException, HttpStatus } from '@nestjs/common';
import type { ErrorBody, FieldError } from '@telemetry/shared';

const CODES: Record<number, string> = {
  400: 'BAD_REQUEST',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  415: 'UNSUPPORTED_MEDIA_TYPE',
};

// Every error leaves the API as { error: { code, message, details? } }. Unexpected ones become a generic 500.
export function toErrorResponse(exception: unknown): { status: number; body: ErrorBody } {
  if (!(exception instanceof HttpException)) {
    return {
      status: HttpStatus.INTERNAL_SERVER_ERROR,
      body: { error: { code: 'INTERNAL_ERROR', message: 'Unexpected server error' } },
    };
  }

  const status = exception.getStatus();
  const response = exception.getResponse();
  const fallbackCode = CODES[status] ?? (status >= 500 ? 'INTERNAL_ERROR' : 'ERROR');

  if (typeof response === 'object' && response !== null) {
    const r = response as { code?: unknown; message?: unknown; details?: FieldError[] };
    const message = Array.isArray(r.message) ? r.message.join('; ') : String(r.message ?? exception.message);
    return {
      status,
      body: {
        error: {
          code: typeof r.code === 'string' ? r.code : fallbackCode,
          message: status >= 500 ? 'Unexpected server error' : message,
          ...(r.details ? { details: r.details } : {}),
        },
      },
    };
  }

  return {
    status,
    body: { error: { code: fallbackCode, message: status >= 500 ? 'Unexpected server error' : String(response) } },
  };
}
