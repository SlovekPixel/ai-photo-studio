import { createZodDto } from 'nestjs-zod';
import { createResultRunArchiveTicketSchema } from 'types/gallery/schemas';

export class CreateResultRunArchiveTicketDto extends createZodDto(
  createResultRunArchiveTicketSchema,
) {}
