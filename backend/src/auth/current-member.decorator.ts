import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { AuthedRequest } from './auth.guard.js';
import type { Member } from '../types.js';

/** The signed-in member, set by AuthGuard. Same role as getCurrentMember() in the plan. */
export const CurrentMember = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): Member => ctx.switchToHttp().getRequest<AuthedRequest>().member,
);
