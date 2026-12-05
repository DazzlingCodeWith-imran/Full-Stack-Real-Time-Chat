import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';

export class AppError extends Error {
  statusCode: number;
  constructor(message: string, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({ error: 'Endpoint not found' });
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof ZodError) {
    const message = err.issues.map((i) => i.message).join(', ');
    res.status(400).json({ error: message || 'Validation failed' });
    return;
  }

  if (err instanceof AppError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }

  const anyErr = err as { code?: string; message?: string; status?: number };
  if (anyErr?.code === 'LIMIT_FILE_SIZE') {
    res.status(413).json({ error: 'File exceeds the 25 MB upload limit' });
    return;
  }

  console.error('[api:error]', err);
  const status = anyErr?.status && anyErr.status >= 400 && anyErr.status < 600 ? anyErr.status : 500;
  res.status(status).json({
    error: status === 500 ? 'Internal server error' : anyErr?.message || 'Request failed',
  });
}
