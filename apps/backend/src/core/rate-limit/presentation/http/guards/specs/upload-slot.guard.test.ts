import { EventEmitter } from 'node:events';
import type { ExecutionContext } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { UPLOADS_PER_USER_LIMIT } from '~/core/rate-limit/application/constants/rate-limit';
import { UploadSlotsService } from '~/core/rate-limit/application/services/upload-slots.service';
import { UploadSlotGuard } from '~/core/rate-limit/presentation/http/guards/upload-slot.guard';

/** Ответ, который закрывается по команде теста; closed — клиент ушёл ещё до guard'а. */
class FakeResponse extends EventEmitter {
  constructor(public closed = false) {
    super();
  }

  close() {
    this.closed = true;
    this.emit('close');
  }
}

const contextFor = (response: FakeResponse) =>
  ({
    switchToHttp: () => ({
      getRequest: () => ({ authSession: { user: { id: 'maria-id', login: 'maria' } } }),
      getResponse: () => response,
    }),
  }) as unknown as ExecutionContext;

describe('UploadSlotGuard', () => {
  it('Должен держать слот до закрытия ответа, а сверх лимита — отвечать 429', () => {
    const guard = new UploadSlotGuard(new UploadSlotsService());
    const responses = Array.from({ length: UPLOADS_PER_USER_LIMIT }, () => new FakeResponse());

    for (const response of responses) expect(guard.canActivate(contextFor(response))).toBe(true);
    expect(() => guard.canActivate(contextFor(new FakeResponse()))).toThrow(
      'Слишком много загрузок одновременно',
    );

    responses[0]!.close();

    expect(guard.canActivate(contextFor(new FakeResponse()))).toBe(true);
  });

  it('Должен сразу вернуть слот, если клиент оборвал соединение ещё до guard’а', () => {
    const slots = new UploadSlotsService();
    const guard = new UploadSlotGuard(slots);

    for (let attempt = 0; attempt <= UPLOADS_PER_USER_LIMIT; attempt++)
      expect(guard.canActivate(contextFor(new FakeResponse(true)))).toBe(true);
  });
});
