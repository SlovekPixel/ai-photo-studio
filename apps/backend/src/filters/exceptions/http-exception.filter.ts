import { Catch, HttpException } from '@nestjs/common';
import {
  AbstractExceptionFilter,
  type HandledExceptionType,
} from '~/filters/exceptions/abstract-exception.filter';

@Catch(HttpException)
export class HttpExceptionFilter extends AbstractExceptionFilter<HttpException> {
  protected handle(exception: HttpException): HandledExceptionType {
    return { statusCode: exception.getStatus(), message: exception.message };
  }
}
