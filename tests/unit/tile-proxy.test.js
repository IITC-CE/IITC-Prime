import vm from 'node:vm';
import { describe, expect, test } from 'vitest';
import { buildTileProxyScript } from '@/utils/tile-proxy';

// Minimal Leaflet: init hooks run on construction, getTileUrl fills {z}/{x}/{y}
const makeLeaflet = () => {
  const hooks = [];
  function TileLayer(url) {
    this._url = url;
    hooks.forEach(hook => hook.call(this));
  }
  TileLayer.prototype.getTileUrl = function (c) {
    return this._url.replace('{z}', c.z).replace('{x}', c.x).replace('{y}', c.y);
  };
  TileLayer.addInitHook = fn => hooks.push(fn);
  return { TileLayer };
};

const makePage = () => {
  const page = { URL, location: { href: 'https://intel.ingress.com/intel' } };
  page.window = page;
  vm.createContext(page);
  return page;
};

const runScript = page => vm.runInContext(buildTileProxyScript(), page);

const tileUrl = (page, url) => {
  const layer = new page.window.L.TileLayer(url);
  return layer.getTileUrl({ z: 1, x: 2, y: 3 });
};

describe('tile proxy page script', () => {
  test.each([
    [
      'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
      'iitc-tile://tile.openstreetmap.org/1/2/3.png',
    ],
    [
      'https://a.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png?v=2',
      'iitc-tile://a.tile.openstreetmap.fr/hot/1/2/3.png?v=2',
    ],
    ['//tile.openstreetmap.org/{z}/{x}/{y}.png', 'iitc-tile://tile.openstreetmap.org/1/2/3.png'],
    [
      'https://tile.notopenstreetmap.org/{z}/{x}/{y}.png',
      'https://tile.notopenstreetmap.org/1/2/3.png',
    ],
  ])('%s -> %s', (template, expected) => {
    const page = makePage();
    runScript(page);
    page.window.L = makeLeaflet();
    expect(tileUrl(page, template)).toBe(expected);
  });

  test('patches Leaflet that is already loaded', () => {
    const page = makePage();
    page.window.L = makeLeaflet();
    runScript(page);
    expect(tileUrl(page, 'https://tile.openstreetmap.org/{z}/{x}/{y}.png')).toBe(
      'iitc-tile://tile.openstreetmap.org/1/2/3.png'
    );
  });
});
