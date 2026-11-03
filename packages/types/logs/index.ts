import type { z } from 'zod';
import type { logEntrySchema, logLevelSchema, logsPageSchema, logsQuerySchema } from './schemas';

export type LogLevelType = z.infer<typeof logLevelSchema>;
export type LogEntryType = z.infer<typeof logEntrySchema>;
export type LogsQueryType = z.infer<typeof logsQuerySchema>;
export type LogsPageType = z.infer<typeof logsPageSchema>;
