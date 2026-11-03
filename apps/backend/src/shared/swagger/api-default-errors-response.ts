import { HttpStatus } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import { ErrorResponseDto } from '~/shared/dto/error-response.dto';

type ErrorDescriptionsType = Partial<Record<HttpStatus, string>>;

const DEFAULT_ERRORS: ErrorDescriptionsType = {
  [HttpStatus.INTERNAL_SERVER_ERROR]: 'Внутренняя ошибка сервера',
};

/** Ответы-ошибки эндпоинта в едином формате ErrorResponse. 500 добавляется всегда. */
export const ApiDefaultErrorsResponse = (errors: ErrorDescriptionsType = {}) =>
  Object.entries({ ...DEFAULT_ERRORS, ...errors }).map(([status, description]) =>
    ApiResponse({ status: Number(status), description, type: ErrorResponseDto }),
  );
