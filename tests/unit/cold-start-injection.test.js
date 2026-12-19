import { describe, expect, test, vi } from 'vitest';
import {
  PLUGINS_INJECTED_MAP,
  batchInjectPluginScripts,
  createColdStartCoordinator,
  wrapWithInjectedGuard,
} from '@/utils/manager/plugin-injection';

const createDeferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

describe('wrapWithInjectedGuard', () => {
  const runInWindow = (win, script) => {
    const fn = new Function('window', script);
    return fn(win);
  };

  test('runs code once and prevents duplicate execution on success', () => {
    const win = {};
    const wrapped = wrapWithInjectedGuard('plugin-a', 'window.runs = (window.runs || 0) + 1;');

    runInWindow(win, wrapped);
    runInWindow(win, wrapped);

    expect(win.runs).toBe(1);
    expect(win[PLUGINS_INJECTED_MAP]['plugin-a']).toBe(true);
  });

  test('deletes guard entry and rethrows on synchronous error so retry succeeds', () => {
    const win = {};
    const wrapped = wrapWithInjectedGuard(
      'plugin-core',
      'if (typeof window.__iitc_gm__ === "undefined") { throw new ReferenceError("__iitc_gm__ is not defined"); } window.booted = (window.booted || 0) + 1;'
    );

    expect(() => runInWindow(win, wrapped)).toThrowError(ReferenceError);
    expect(win[PLUGINS_INJECTED_MAP]['plugin-core']).toBeUndefined();
    expect('plugin-core' in win[PLUGINS_INJECTED_MAP]).toBe(false);

    win.__iitc_gm__ = {};
    runInWindow(win, wrapped);
    runInWindow(win, wrapped);

    expect(win.booted).toBe(1);
    expect(win[PLUGINS_INJECTED_MAP]['plugin-core']).toBe(true);
  });

  test('handles trailing single-line comments safely', () => {
    const win = {};
    const wrapped = wrapWithInjectedGuard('plugin-comment', 'window.ok = true; // trailing');

    runInWindow(win, wrapped);

    expect(win.ok).toBe(true);
    expect(win[PLUGINS_INJECTED_MAP]['plugin-comment']).toBe(true);
  });
});

describe('batchInjectPluginScripts', () => {
  test('executes GM_API, core, and plugins in a single executeJavaScript call before setTimeout(boot)', async () => {
    const files = {
      '/plugins/gm.js': wrapWithInjectedGuard('gm-api', 'window.__iitc_gm__ = { ready: true };'),
      '/plugins/core.js': wrapWithInjectedGuard(
        'iitc-core',
        `
        window.bootPlugins = window.bootPlugins || [];
        window.bootLog = [];
        const boot = () => {
          window.bootPlugins.forEach(fn => fn());
          window.bootLog.push('booted');
        };
        if (document.readyState === 'complete') setTimeout(boot, 0);
        `
      ),
      '/plugins/late.js': wrapWithInjectedGuard(
        'late-plugin',
        'window.bootPlugins.push(() => window.bootLog.push("late-plugin"));'
      ),
    };

    const win = {};
    const doc = { readyState: 'complete' };
    const timers = [];
    const scheduleTimeout = fn => timers.push(fn);

    const webview = {
      executeJavaScript: vi.fn(async (code, _async) => {
        const fn = new Function('window', 'document', 'setTimeout', code);
        fn(win, doc, scheduleTimeout);
      }),
    };

    const scripts = [
      { uid: 'gm-api', filePath: '/plugins/gm.js' },
      { uid: 'iitc-core', filePath: '/plugins/core.js' },
      { uid: 'late-plugin', filePath: '/plugins/late.js' },
    ];

    const injectedCount = await batchInjectPluginScripts(webview, scripts, async p => files[p]);

    expect(injectedCount).toBe(3);
    expect(webview.executeJavaScript).toHaveBeenCalledTimes(1);
    expect(webview.executeJavaScript.mock.calls[0][1]).toBe(false);

    // Flush the queued boot timer scheduled by core during document.readyState === 'complete'.
    expect(timers).toHaveLength(1);
    timers[0]();

    expect(win.__iitc_gm__).toEqual({ ready: true });
    expect(win.bootLog).toEqual(['late-plugin', 'booted']);
  });

  test('skips missing files and returns 0 when nothing is readable', async () => {
    const webview = { executeJavaScript: vi.fn() };
    const injectedCount = await batchInjectPluginScripts(
      webview,
      [{ uid: 'no-path' }, { uid: 'empty', filePath: '/empty.js' }],
      async () => ''
    );

    expect(injectedCount).toBe(0);
    expect(webview.executeJavaScript).not.toHaveBeenCalled();
  });
});

describe('createColdStartCoordinator', () => {
  test('Case 1: manager/run finishes before onWebViewLoaded', async () => {
    const events = [];
    const preloadDeferred = createDeferred();
    const pluginDeferred = createDeferred();

    let ready = false;
    const coordinator = createColdStartCoordinator({
      isManagerInitialized: () => true,
      registerPreloadScripts: async () => {
        events.push('preload:start');
        await preloadDeferred.promise;
        events.push('preload:end');
      },
      registerPluginScripts: async () => {
        events.push('plugin:start');
        await pluginDeferred.promise;
        events.push('plugin:end');
      },
      onReady: () => {
        ready = true;
        events.push('ready');
      },
    });

    const loadPromise = coordinator.onWebViewLoaded();
    expect(events).toEqual(['preload:start']);
    expect(ready).toBe(false);

    preloadDeferred.resolve();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(events).toEqual(['preload:start', 'preload:end', 'plugin:start']);
    expect(ready).toBe(false);

    pluginDeferred.resolve();
    await loadPromise;
    expect(ready).toBe(true);
    expect(events).toEqual(['preload:start', 'preload:end', 'plugin:start', 'plugin:end', 'ready']);
  });

  test('Case 2: onWebViewLoaded finishes preloads before manager/run finishes', async () => {
    const events = [];
    let managerReady = false;
    let ready = false;

    const coordinator = createColdStartCoordinator({
      isManagerInitialized: () => managerReady,
      registerPreloadScripts: async () => {
        events.push('preload:start');
        events.push('preload:end');
      },
      registerPluginScripts: async () => {
        events.push('plugin:start');
        events.push('plugin:end');
      },
      onReady: () => {
        ready = true;
        events.push('ready');
      },
    });

    await coordinator.onWebViewLoaded();
    expect(ready).toBe(false);
    expect(events).toEqual(['preload:start', 'preload:end']);

    managerReady = true;
    await coordinator.onManagerRunAfter();
    expect(ready).toBe(true);
    expect(events).toEqual(['preload:start', 'preload:end', 'plugin:start', 'plugin:end', 'ready']);
  });

  test('Case 2b: manager/run finishes while preloads are in flight -> serializes preload before plugins without double pass', async () => {
    const events = [];
    const preloadDeferred = createDeferred();
    let managerReady = false;
    let pluginCalls = 0;
    let ready = false;

    const coordinator = createColdStartCoordinator({
      isManagerInitialized: () => managerReady,
      registerPreloadScripts: async () => {
        events.push('preload:start');
        await preloadDeferred.promise;
        events.push('preload:end');
      },
      registerPluginScripts: async () => {
        pluginCalls += 1;
        events.push(`plugin:run-${pluginCalls}`);
      },
      onReady: () => {
        ready = true;
        events.push('ready');
      },
    });

    const loadPromise = coordinator.onWebViewLoaded();
    managerReady = true;
    const managerPromise = coordinator.onManagerRunAfter();

    // Plugin registration must wait until preload finishes.
    await Promise.resolve();
    expect(events).toEqual(['preload:start']);
    expect(pluginCalls).toBe(0);

    preloadDeferred.resolve();
    await Promise.all([loadPromise, managerPromise]);

    expect(ready).toBe(true);
    expect(pluginCalls).toBe(1);
    expect(events.indexOf('preload:end')).toBeLessThan(events.indexOf('plugin:run-1'));
  });

  test('Case 3: manager/run failure never hangs scriptsReady', async () => {
    let ready = false;
    const coordinator = createColdStartCoordinator({
      isManagerInitialized: () => false,
      registerPreloadScripts: async () => {},
      registerPluginScripts: async () => {},
      onReady: () => {
        ready = true;
      },
    });

    await coordinator.onWebViewLoaded();
    expect(ready).toBe(false);

    await coordinator.onManagerRunError();
    expect(ready).toBe(true);
  });

  test('Case 3b: manager/run fails before onWebViewLoaded -> flips ready once preloads complete', async () => {
    let ready = false;
    const preloadDeferred = createDeferred();
    const coordinator = createColdStartCoordinator({
      isManagerInitialized: () => false,
      registerPreloadScripts: async () => {
        await preloadDeferred.promise;
      },
      registerPluginScripts: async () => {},
      onReady: () => {
        ready = true;
      },
    });

    await coordinator.onManagerRunError();
    expect(ready).toBe(false);

    const loadPromise = coordinator.onWebViewLoaded();
    expect(ready).toBe(false);

    preloadDeferred.resolve();
    await loadPromise;
    expect(ready).toBe(true);
  });
});
