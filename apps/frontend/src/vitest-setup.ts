import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

afterEach(() => {
  cleanup();
});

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

// jsdom не умеет getComputedStyle для псевдоэлементов (antd спрашивает про скроллбар) — отвечаем без них
const { getComputedStyle } = window;
window.getComputedStyle = (element) => getComputedStyle(element);
