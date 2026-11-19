import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

afterEach(() => {
  cleanup();
});

// Первый показ страницы ждёт ленивый чанк роута: при общем прогоне с тестами бэкенда это бывает
// дольше стандартной секунды findBy*
configure({ asyncUtilTimeout: 3_000 });

// antd читает matchMedia (адаптивные компоненты) — в jsdom его нет
Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

// antd (Table, Menu, Select) следит за размерами через ResizeObserver — в jsdom его нет
globalThis.ResizeObserver = class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

// галерея грузит фото, когда они показались на экране, — в jsdom IntersectionObserver нет: видно всё сразу
globalThis.IntersectionObserver = class {
  readonly root = null;
  readonly rootMargin = '';
  readonly scrollMargin = '';
  readonly thresholds = [];

  constructor(private readonly callback: IntersectionObserverCallback) {}

  observe(target: Element) {
    this.callback(
      [{ target, isIntersecting: true, intersectionRatio: 1 } as IntersectionObserverEntry],
      this,
    );
  }

  unobserve() {}
  disconnect() {}
  takeRecords() {
    return [];
  }
};

// jsdom не умеет getComputedStyle для псевдоэлементов (antd спрашивает про скроллбар) — отвечаем без них
const { getComputedStyle } = window;
window.getComputedStyle = (element) => getComputedStyle(element);
