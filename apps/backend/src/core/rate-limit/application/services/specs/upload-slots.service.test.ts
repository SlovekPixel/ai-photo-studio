import { describe, expect, it } from 'vitest';
import { UPLOADS_PER_USER_LIMIT } from '~/core/rate-limit/application/constants/rate-limit';
import { UploadSlotsService } from '~/core/rate-limit/application/services/upload-slots.service';

const takeAll = (slots: UploadSlotsService, userId: string) =>
  Array.from({ length: UPLOADS_PER_USER_LIMIT }, () => slots.tryAcquire(userId)!);

describe('UploadSlotsService', () => {
  it('Должен давать пользователю не больше UPLOADS_PER_USER_LIMIT слотов, не трогая других', () => {
    const slots = new UploadSlotsService();

    expect(takeAll(slots, 'maria').every(Boolean)).toBe(true);
    expect(slots.tryAcquire('maria')).toBeNull();
    expect(slots.tryAcquire('ivan')).not.toBeNull();
  });

  it('Должен возвращать слот один раз, сколько ни вызывай освобождение', () => {
    const slots = new UploadSlotsService();
    const [first] = takeAll(slots, 'maria');

    first!();
    first!();

    // освободился ровно один слот
    expect(slots.tryAcquire('maria')).not.toBeNull();
    expect(slots.tryAcquire('maria')).toBeNull();
  });
});
