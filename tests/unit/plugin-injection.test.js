import { describe, expect, test } from 'vitest';
import {
  PLUGINS_INJECTED_MAP,
  planPluginRegistration,
  scriptHash,
  wrapWithInjectedGuard,
} from '@/utils/manager/plugin-injection';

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

// Document-start lists as WKUserContentController and addDocumentStartJavaScript keep
// them: adding a script appends it, removing it takes it out.
const applyPlan = (list, plan, onStep) => {
  for (const uid of plan.remove) {
    list.splice(list.indexOf(uid), 1);
    onStep(list);
  }
  for (const { uid } of plan.add) {
    list.push(uid);
    onStep(list);
  }
};

const scripts = (...entries) => entries.map(([uid, code]) => ({ uid, hash: scriptHash(code) }));

describe('planPluginRegistration', () => {
  const registered = scripts(
    ['gm_api', 'gm v1'],
    ['core', 'core v1'],
    ['a', 'a v1'],
    ['b', 'b v1']
  );

  test('touches nothing when no script changed', () => {
    const plan = planPluginRegistration(
      registered,
      scripts(['gm_api', 'gm v1'], ['core', 'core v1'], ['a', 'a v1'], ['b', 'b v1'])
    );
    expect(plan).toEqual({ remove: [], add: [] });
  });

  test.each([
    [
      'GM API changed',
      [
        ['gm_api', 'gm v2'],
        ['core', 'core v1'],
        ['a', 'a v1'],
        ['b', 'b v1'],
      ],
    ],
    [
      'plugin updated',
      [
        ['gm_api', 'gm v1'],
        ['core', 'core v1'],
        ['a', 'a v2'],
        ['b', 'b v1'],
      ],
    ],
    [
      'plugin disabled',
      [
        ['gm_api', 'gm v2'],
        ['core', 'core v1'],
        ['b', 'b v1'],
      ],
    ],
    [
      'plugin enabled',
      [
        ['gm_api', 'gm v2'],
        ['core', 'core v1'],
        ['a', 'a v1'],
        ['c', 'c v1'],
        ['b', 'b v1'],
      ],
    ],
    [
      'new native view',
      [
        ['gm_api', 'gm v1'],
        ['core', 'core v1'],
        ['a', 'a v1'],
        ['b', 'b v1'],
      ],
      true,
    ],
  ])('%s: the GM API stays first at every step', (_, nextEntries, reset) => {
    const next = scripts(...nextEntries);
    const from = reset ? registered.map(({ uid }) => ({ uid, hash: null })) : registered;
    const list = from.map(s => s.uid);

    applyPlan(list, planPluginRegistration(from, next), step => {
      if (step.length) expect(step[0]).toBe('gm_api');
    });
    expect(list).toEqual(next.map(s => s.uid));
  });
});
