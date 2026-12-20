import { describe, expect, test } from 'vitest';
import { PLUGINS_INJECTED_MAP, wrapWithInjectedGuard } from '@/utils/manager/plugin-injection';

const run = (win, script) => new Function('window', script)(win);

describe('wrapWithInjectedGuard', () => {
  const plugin = wrapWithInjectedGuard('plugin', 'window.runs = (window.runs || 0) + 1;', {
    needsGmApi: true,
  });

  test('leaves a GM-wrapped script unclaimed until the GM API has run', () => {
    const win = {};
    run(win, plugin);
    expect(win.runs).toBeUndefined();
    expect(win[PLUGINS_INJECTED_MAP]).toEqual({});

    run(
      win,
      wrapWithInjectedGuard('gm', 'window.__iitc_gm__ = function () {};', { needsGmApi: false })
    );
    run(win, plugin);
    run(win, plugin);
    expect(win.runs).toBe(1);
  });
});
