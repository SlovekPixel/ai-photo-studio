import { createZodDto } from 'nestjs-zod';
import { resultRunArchiveTicketSchema } from 'types/gallery/schemas';

export class ResultRunArchiveTicketDto extends createZodDto(resultRunArchiveTicketSchema) {}
