import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Response } from 'express';

/** Every error leaves the API as `{ error, code }`. Internal details are logged, not returned. */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly log = new Logger('Error');

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'object' && body !== null && 'code' in body) {
        if (status >= 500) this.log.error(exception.message);
        return res.status(status).json(body);
      }
      const raw = typeof body === 'object' && body !== null ? (body as { message?: unknown }).message : body;
      const message = Array.isArray(raw) ? raw.join('; ') : String(raw ?? exception.message);
      const code = status === HttpStatus.BAD_REQUEST ? 'VALIDATION' : status === HttpStatus.NOT_FOUND ? 'NOT_FOUND' : 'ERROR';
      return res.status(status).json({ error: message, code });
    }

    this.log.error(exception instanceof Error ? exception.stack : String(exception));
    return res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({ error: 'internal error', code: 'INTERNAL' });
  }
}
