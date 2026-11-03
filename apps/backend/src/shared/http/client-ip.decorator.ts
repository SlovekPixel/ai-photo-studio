import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';
import { getClientIp } from '~/shared/http/get-client-ip';

export const ClientIp = createParamDecorator((_: unknown, context: ExecutionContext): string =>
  getClientIp(context.switchToHttp().getRequest<Request>()),
);
