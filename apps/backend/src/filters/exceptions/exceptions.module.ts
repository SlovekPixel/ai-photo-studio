import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { AllExceptionsFilter } from '~/filters/exceptions/all-exceptions.filter';
import { ErrorWithDetailsFilter } from '~/filters/exceptions/error-with-details.filter';
import { HttpExceptionFilter } from '~/filters/exceptions/http-exception.filter';
import { ZodValidationExceptionFilter } from '~/filters/exceptions/zod-validation-exception.filter';

// Порядок важен: Nest перебирает глобальные фильтры с конца и берёт первый подходящий.
// Поэтому общий fallback — первым, самые узкие (наследники HttpException) — последними.
@Module({
  providers: [
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
    { provide: APP_FILTER, useClass: ErrorWithDetailsFilter },
    { provide: APP_FILTER, useClass: ZodValidationExceptionFilter },
  ],
})
export class ExceptionsModule {}
