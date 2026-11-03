import type { z } from 'zod';
import type { paginationQuerySchema, sortOrderSchema } from './schemas';

export type PaginationQueryType = z.infer<typeof paginationQuerySchema>;
export type SortOrderType = z.infer<typeof sortOrderSchema>;
