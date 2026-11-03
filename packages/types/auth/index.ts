import type { z } from 'zod';
import type { authSessionSchema, authUserSchema, loginSchema } from './schemas';

export type LoginType = z.infer<typeof loginSchema>;
export type AuthUserType = z.infer<typeof authUserSchema>;
export type AuthSessionType = z.infer<typeof authSessionSchema>;
