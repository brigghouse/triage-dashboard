import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiReady, setApiStarter } from './ready';

afterEach(() => {
  setApiStarter(() => Promise.resolve());
});

describe('apiReady', () => {
  it('starts the mock API lazily, once', async () => {
    const start = vi.fn(() => Promise.resolve('started'));
    setApiStarter(start);
    expect(start).not.toHaveBeenCalled();
    await expect(apiReady()).resolves.toBe('started');
    await apiReady();
    expect(start).toHaveBeenCalledTimes(1);
  });
});
