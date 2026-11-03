import type { z } from 'zod';
import type { errorResponseSchema } from './schemas';

export type ErrorResponseType = z.infer<typeof errorResponseSchema>;
