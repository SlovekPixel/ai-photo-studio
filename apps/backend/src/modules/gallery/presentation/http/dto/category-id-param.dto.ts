import { createZodDto } from 'nestjs-zod';
import { categoryIdParamSchema } from '~/modules/gallery/domain/types/category-id-param.type';

export class CategoryIdParamDto extends createZodDto(categoryIdParamSchema) {}
