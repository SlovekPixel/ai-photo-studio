import { createZodDto } from 'nestjs-zod';
import { registrationSchema } from 'types/users/schemas';

export class RegistrationDto extends createZodDto(registrationSchema) {}
