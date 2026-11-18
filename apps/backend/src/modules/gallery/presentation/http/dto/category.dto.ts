import { createZodDto } from 'nestjs-zod';
import { categorySchema } from 'types/gallery/schemas';

export class CategoryDto extends createZodDto(categorySchema) {}
