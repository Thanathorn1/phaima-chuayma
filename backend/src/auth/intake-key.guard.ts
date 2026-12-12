import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { ApiError } from '../common/api-error.js';
import { safeEqual } from './safe-equal.js';

/**
 * POST /api/cases comes from our own servers (LINE webhook, LIFF backend),
 * not from staff. They send the shared secret in `x-intake-key`.
 */
@Injectable()
export class IntakeKeyGuard implements CanActivate {
  private readonly key: string;

  constructor(config: ConfigService) {
    this.key = config.getOrThrow<string>('INTAKE_API_KEY');
  }

  canActivate(ctx: ExecutionContext): boolean {
    const sent = ctx.switchToHttp().getRequest<Request>().headers['x-intake-key'];
    if (!safeEqual(sent, this.key)) throw new ApiError('UNAUTHORIZED', 'invalid intake key');
    return true;
  }
}
