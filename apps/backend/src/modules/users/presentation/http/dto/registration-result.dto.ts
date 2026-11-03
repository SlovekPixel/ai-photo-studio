import { createZodDto } from 'nestjs-zod';
import { registrationResultSchema } from 'types/users/schemas';

export class RegistrationResultDto extends createZodDto(registrationResultSchema) {}
