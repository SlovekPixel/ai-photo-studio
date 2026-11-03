import type { LoggerService } from '@nestjs/common';

export const LOGGER_PORT = Symbol('ILoggerPort');

/**
 * Логгер приложения. Подключается через `app.useLogger(app.get(LOGGER_PORT))`,
 * после чего обычные `new Logger(Context)` в классах пишут через него.
 */
export type ILoggerPort = LoggerService;
