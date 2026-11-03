import { ConsoleLogger, Logger } from '@nestjs/common';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { mock, mockReset } from 'vitest-mock-extended';
import type { ILogStorePort } from '~/core/logger/application/ports/log-store.port';
import { AppLoggerAdapter } from '~/core/logger/infrastructure/adapters/app-logger.adapter';
import { createConfigStub } from '~/shared/test-utils/create-config-stub';

describe('AppLoggerAdapter', () => {
  const store = mock<ILogStorePort>();
  const logger = new AppLoggerAdapter(store, createConfigStub({ LOG_LEVEL: 'silent' }));

  beforeEach(() => {
    mockReset(store);
    store.save.mockResolvedValue(undefined);
  });

  afterAll(() => {
    Logger.overrideLogger(new ConsoleLogger());
  });

  it('Должен писать в журнал событие с HTTP-контекстом', () => {
    logger.log(
      'GET /api/auth/me 200 2ms',
      { method: 'GET', path: '/api/auth/me', statusCode: 200, ip: '10.0.0.1' },
      'HTTP',
    );

    expect(store.save).toHaveBeenCalledWith({
      timestamp: expect.any(String),
      level: 'log',
      context: 'HTTP',
      message: 'GET /api/auth/me 200 2ms',
      method: 'GET',
      path: '/api/auth/me',
      statusCode: 200,
      ip: '10.0.0.1',
      comment: undefined,
    });
  });

  it('Должен не писать в журнал служебные log-сообщения без контекста запроса', () => {
    logger.log('Nest application successfully started', 'NestApplication');
    logger.debug('подробности');

    expect(store.save).not.toHaveBeenCalled();
  });

  it('Должен всегда писать warn и error, а stack ошибки — в комментарий', () => {
    logger.warn('Медленный ответ', 'Gallery');
    logger.error('Сломалось', 'Error: boom\n    at handler', 'AllExceptionsFilter');

    expect(store.save).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ level: 'warn', context: 'Gallery', message: 'Медленный ответ' }),
    );
    expect(store.save).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        level: 'error',
        context: 'AllExceptionsFilter',
        message: 'Сломалось',
        comment: 'Error: boom\n    at handler',
      }),
    );
  });

  it('Должен получать события из обычного Nest Logger после useLogger', () => {
    Logger.overrideLogger(logger);

    new Logger('Security').warn('IP 10.0.0.1 заблокирован на 10 мин.', {
      ip: '10.0.0.1',
      comment: 'Неудачных попыток: 3',
    });

    expect(store.save).toHaveBeenCalledWith(
      expect.objectContaining({
        level: 'warn',
        context: 'Security',
        ip: '10.0.0.1',
        comment: 'Неудачных попыток: 3',
      }),
    );
  });

  it('Должен не падать, если запись в журнал не удалась', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    store.save.mockRejectedValue(new Error('disk full'));

    expect(() => logger.error('Сломалось')).not.toThrow();
    await vi.waitFor(() => expect(consoleError).toHaveBeenCalled());

    consoleError.mockRestore();
  });
});
