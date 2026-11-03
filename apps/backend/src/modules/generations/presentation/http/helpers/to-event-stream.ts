import type { MessageEvent } from '@nestjs/common';
import { Observable } from 'rxjs';

interface EventStreamOptionsType {
  heartbeatMs: number;
  lifetimeMs: number;
}

/**
 * События → SSE. Комментарий-пинг не даёт прокси закрыть молчащее соединение.
 * Поток живёт не дольше access-токена: клиент переподключается со свежим токеном,
 * поэтому заблокированный пользователь не досмотрит ход генерации по старому соединению.
 */
export const toEventStream = <T extends { type: string }>(
  events$: Observable<T>,
  { heartbeatMs, lifetimeMs }: EventStreamOptionsType,
): Observable<MessageEvent> =>
  new Observable<MessageEvent>((subscriber) => {
    const heartbeat = setInterval(() => subscriber.next({ comment: 'ping' }), heartbeatMs);
    const lifetime = setTimeout(() => subscriber.complete(), lifetimeMs);
    const subscription = events$.subscribe({
      next: (event) => subscriber.next({ type: event.type, data: event }),
      error: (error: unknown) => subscriber.error(error),
      complete: () => subscriber.complete(),
    });

    return () => {
      clearInterval(heartbeat);
      clearTimeout(lifetime);
      subscription.unsubscribe();
    };
  });
