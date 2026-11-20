import { createZodDto } from 'nestjs-zod';
import { createResultsArchiveTicketSchema } from 'types/gallery/schemas';

export class CreateResultsArchiveTicketDto extends createZodDto(createResultsArchiveTicketSchema) {}
