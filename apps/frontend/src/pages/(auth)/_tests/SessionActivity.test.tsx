import { fireEvent, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as authApi from '../_api';
import { SessionActivity } from '../_components/SessionActivity';

vi.mock('../_api', () => ({ reportActivity: vi.fn() }));

describe('SessionActivity', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(authApi.reportActivity).mockReset().mockResolvedValue(undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('Должен сообщать об активности не чаще раза в минуту', () => {
    render(<SessionActivity />);

    fireEvent.keyDown(window);
    expect(authApi.reportActivity).not.toHaveBeenCalled();

    vi.advanceTimersByTime(60_000);
    fireEvent.pointerDown(window);
    fireEvent.keyDown(window);

    expect(authApi.reportActivity).toHaveBeenCalledTimes(1);
  });

  it('Должен молчать, если пользователь ничего не делает', () => {
    render(<SessionActivity />);

    vi.advanceTimersByTime(10 * 60_000);

    expect(authApi.reportActivity).not.toHaveBeenCalled();
  });

  it('Должен снимать слушатели при размонтировании', () => {
    const { unmount } = render(<SessionActivity />);

    unmount();
    vi.advanceTimersByTime(60_000);
    fireEvent.keyDown(window);

    expect(authApi.reportActivity).not.toHaveBeenCalled();
  });
});
