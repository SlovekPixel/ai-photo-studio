import { createZodDto } from 'nestjs-zod';
import { logsPageSchema } from 'types/logs/schemas';

export class LogsPageDto extends createZodDto(logsPageSchema) {}
