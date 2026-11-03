import { createZodDto } from 'nestjs-zod';
import { upscaleGenerationSchema } from 'types/generations/schemas';

export class UpscaleGenerationDto extends createZodDto(upscaleGenerationSchema) {}
