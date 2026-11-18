import { createZodDto } from 'nestjs-zod';
import { categoryBodySchema } from 'types/gallery/schemas';

export class CategoryBodyDto extends createZodDto(categoryBodySchema) {}
