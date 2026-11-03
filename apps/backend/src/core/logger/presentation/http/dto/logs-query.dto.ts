import { createZodDto } from 'nestjs-zod';
import { logsQuerySchema } from 'types/logs/schemas';

export class LogsQueryDto extends createZodDto(logsQuerySchema) {}
