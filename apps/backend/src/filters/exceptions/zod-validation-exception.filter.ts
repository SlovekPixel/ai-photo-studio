import { Catch, HttpStatus } from '@nestjs/common';
import { ZodValidationException } from 'nestjs-zod';
import { ZodError } from 'zod';
import {
  AbstractExceptionFilter,
  type HandledExceptionType,
} from '~/filters/exceptions/abstract-exception.filter';

const formatIssues = ({ issues }: ZodError): string =>
  issues
    .map(({ path, message }) => (path.length > 0 ? `${path.join('.')}: ${message}` : message))
    .join('; ');

@Catch(ZodValidationException)
export class ZodValidationExceptionFilter extends AbstractExceptionFilter<ZodValidationException> {
  protected handle(exception: ZodValidationException): HandledExceptionType {
    const error = exception.getZodError();

    return {
      statusCode: HttpStatus.BAD_REQUEST,
      message: 'Ошибка валидации',
      ...(error instanceof ZodError && { details: formatIssues(error) }),
    };
  }
}
