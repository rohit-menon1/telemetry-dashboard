import { HttpException, HttpStatus } from '@nestjs/common';
import express, { type NextFunction, type Request, type Response } from 'express';
import { toErrorResponse } from '../errors/error-response';

export const MAX_BODY = '10kb';

const BODY_METHODS = new Set(['POST', 'PUT', 'PATCH']);

function send(res: Response, status: number, code: string, message: string): void {
  const { body } = toErrorResponse(new HttpException({ code, message }, status));
  res.status(status).json(body);
}

export function requireJsonContentType(req: Request, res: Response, next: NextFunction): void {
  const emptyBody = req.headers['content-length'] === '0';
  if (BODY_METHODS.has(req.method) && !emptyBody && req.is('application/json') === false) {
    send(res, HttpStatus.UNSUPPORTED_MEDIA_TYPE, 'UNSUPPORTED_MEDIA_TYPE', 'Content-Type must be application/json');
    return;
  }
  next();
}

const parseJson = express.json({ limit: MAX_BODY, strict: true });

export function jsonBody(req: Request, res: Response, next: NextFunction): void {
  parseJson(req, res, (err?: unknown) => {
    if (!err) return next();
    const { type, status } = err as { type?: string; status?: number };
    if (type === 'entity.too.large') {
      send(res, HttpStatus.PAYLOAD_TOO_LARGE, 'PAYLOAD_TOO_LARGE', `Request body must be ${MAX_BODY} or smaller`);
    } else if (status === HttpStatus.UNSUPPORTED_MEDIA_TYPE) {
      send(res, status, 'UNSUPPORTED_MEDIA_TYPE', 'Unsupported charset or content encoding');
    } else {
      send(res, HttpStatus.BAD_REQUEST, 'MALFORMED_JSON', 'Request body is not valid JSON');
    }
  });
}
