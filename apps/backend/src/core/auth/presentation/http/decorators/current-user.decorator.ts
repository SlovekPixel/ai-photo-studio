import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { AuthUserType } from 'types/auth';
import { getAuthSession } from '~/core/auth/presentation/http/decorators/get-auth-session';

export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext): AuthUserType => getAuthSession(context).user,
);
