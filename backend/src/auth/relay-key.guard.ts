import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import { ApiError } from '../common/api-error.js';
import { safeEqual } from './safe-equal.js';

/**
 * POST /api/beacons/sync comes from relay phones (any app user), header `x-relay-key`.
 * The key ships inside the app, so it only stops casual abuse; it is not a secret.
 * Beacon cases are therefore created as credibility 'needs_review'.
 */
@Injectable()
export class RelayKeyGuard implements CanActivate {
  private readonly key: string;

  constructor(config: ConfigService) {
    this.key = config.getOrThrow<string>('RELAY_API_KEY');
  }

  canActivate(ctx: ExecutionContext): boolean {
    const sent = ctx.switchToHttp().getRequest<Request>().headers['x-relay-key'];
    if (!safeEqual(sent, this.key)) throw new ApiError('UNAUTHORIZED', 'invalid relay key');
    return true;
  }
}
