import type { ErrorRequestHandler, RequestHandler } from 'express';
import type { ApiErrorBody } from '@fieldops/shared-types';
import { AppError } from '../errors';

export const notFound: RequestHandler = (req) => {
  throw new AppError('NOT_FOUND', `Route ${req.method} ${req.path} not found`);
};

// Express recognises error middleware by its 4 parameters, so keep `_next`.
export const errorHandler: ErrorRequestHandler = (err: unknown, _req, res, _next) => {
  if (err instanceof AppError) {
    const body: ApiErrorBody = { error: { code: err.code, message: err.message } };
    if (err.details !== undefined) body.error.details = err.details;
    res.status(err.status).json(body);
    return;
  }

  // body-parser errors (malformed JSON, body too large) carry a 4xx `status`.
  const status =
    typeof err === 'object' && err !== null && 'status' in err && typeof err.status === 'number' ? err.status : 500;

  if (status >= 400 && status < 500) {
    const message = err instanceof Error ? err.message : 'Bad request';
    res.status(status).json({ error: { code: 'VALIDATION_ERROR', message } } satisfies ApiErrorBody);
    return;
  }

  console.error(err); // never send stack traces to clients
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Unexpected server error' } } satisfies ApiErrorBody);
};