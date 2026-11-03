import { useEffect } from 'react';
import { reportActivity } from '../_api';

const ACTIVITY_REPORT_INTERVAL_MS = 60_000;

const ACTIVITY_EVENTS = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart'] as const;

/**
 * Продлевает сессию, пока пользователь работает в интерфейсе без запросов к API
 * (читает, листает, заполняет форму). Сообщает бэку не чаще раза в минуту.
 */
export const SessionActivity = () => {
  useEffect(() => {
    // компонент монтируется сразу после входа или refresh — сессия только что продлена
    let lastReportAt = Date.now();

    const handleActivity = () => {
      const now = Date.now();
      if (now - lastReportAt < ACTIVITY_REPORT_INTERVAL_MS) return;

      lastReportAt = now;
      reportActivity().catch(() => undefined);
    };

    for (const type of ACTIVITY_EVENTS)
      window.addEventListener(type, handleActivity, { passive: true });

    return () => {
      for (const type of ACTIVITY_EVENTS) window.removeEventListener(type, handleActivity);
    };
  }, []);

  return null;
};
