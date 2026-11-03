import { Catch } from '@nestjs/common';
import {
  AbstractExceptionFilter,
  type HandledExceptionType,
} from '~/filters/exceptions/abstract-exception.filter';
import { ErrorWithDetails } from '~/shared/errors/error-with-details';

@Catch(ErrorWithDetails)
export class ErrorWithDetailsFilter extends AbstractExceptionFilter<ErrorWithDetails> {
  protected handle(exception: ErrorWithDetails): HandledExceptionType {
    return {
      statusCode: exception.getStatus(),
      message: exception.message,
      details: exception.details,
    };
  }
}
