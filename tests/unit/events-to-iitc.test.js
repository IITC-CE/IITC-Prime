import vm from 'node:vm';
import { describe, expect, test, vi } from 'vitest';
import {
  setView,
  switchToPane,
  userLocationLocate,
  userLocationOrientation,
  userLocationUpdate,
} from '@/utils/bridge/events-to-iitc';

const run = (script, window = {}) => vm.runInNewContext(script, { window });

describe('scripts sent before IITC has booted', () => {
  test.each([
    ['switchToPane', switchToPane('map')],
    ['setView', setView(1, 2, true)],
    ['userLocationLocate', userLocationLocate(1, 2, 10, true)],
    ['userLocationUpdate', userLocationUpdate(1, 2)],
    ['userLocationOrientation', userLocationOrientation(90)],
  ])('%s does not throw', (_, script) => {
    expect(run(script)).toBe(true);
  });

  // IITC has replaced the page with its own, whose <div id="map"> is reachable as window.map,
  // and has defined its plugins, but has not created the map yet
  test.each([
    ['setView', setView(1, 2, true)],
    ['userLocationLocate', userLocationLocate(1, 2, 10, true)],
  ])('%s does not call the map', (_, script) => {
    const locate = vi.fn(() => window.map.getBoundsZoom());
    const window = { map: {}, plugin: { userLocation: { locate } } };
    expect(run(script, window)).toBe(true);
    expect(locate).not.toHaveBeenCalled();
  });
});

describe('scripts sent to a booted IITC', () => {
  test('switchToPane shows the pane', () => {
    const show = vi.fn();
    run(switchToPane('info'), { show });
    expect(show).toHaveBeenCalledWith('info');
  });

  test('setView moves the map', () => {
    const map = { setView: vi.fn(), getZoom: () => 15 };
    run(setView(1, 2, true), { iitcLoaded: true, map });
    expect(map.setView).toHaveBeenCalledWith([1, 2], 15);
  });

  test('userLocation scripts reach the plugin', () => {
    const userLocation = {
      locate: vi.fn(),
      onLocationChange: vi.fn(),
      onOrientationChange: vi.fn(),
    };
    const window = { iitcLoaded: true, plugin: { userLocation } };
    run(userLocationLocate(1, 2, 10, true), window);
    run(userLocationUpdate(3, 4), window);
    run(userLocationOrientation(null), window);
    expect(userLocation.locate).toHaveBeenCalledWith(1, 2, 10, true);
    expect(userLocation.onLocationChange).toHaveBeenCalledWith(3, 4);
    expect(userLocation.onOrientationChange).toHaveBeenCalledWith(null);
  });
});
