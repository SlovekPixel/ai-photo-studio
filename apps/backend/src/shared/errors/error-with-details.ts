import { HttpException, HttpStatus } from '@nestjs/common';

interface ErrorWithDetailsOptions {
  /** Текст для пользователя. */
  message: string;
  /** Технические подробности: причина от внешней системы и т.п. */
  details?: string;
  status?: HttpStatus;
}

export class ErrorWithDetails extends HttpException {
  readonly details?: string;

  constructor({
    message,
    details,
    status = HttpStatus.INTERNAL_SERVER_ERROR,
  }: ErrorWithDetailsOptions) {
    super(message, status);
    this.details = details;
  }
}
