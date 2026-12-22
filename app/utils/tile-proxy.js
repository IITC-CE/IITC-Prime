// Copyright (C) 2026 IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

// OpenStreetMap tile servers require a User-Agent that names the app, and a WebView can
// only send its browser one. Leaflet tile URLs on these hosts are rewritten to
// TILE_PROXY_SCHEME and fetched natively. iOS cannot intercept https requests from
// WKWebView, so Android takes the same path to keep both platforms alike.

export const TILE_PROXY_SCHEME = 'iitc-tile';

// Hosts whose tiles, including those on subdomains, go through the proxy
export const TILE_PROXY_HOSTS = ['openstreetmap.org', 'openstreetmap.fr'];

/**
 * User-Agent the native proxy sends to tile servers
 * @param {string} version - App version name
 * @returns {string}
 */
export const tileProxyUserAgent = version =>
  `IITC-Prime/${version} (+https://github.com/IITC-CE/IITC-Prime)`;

/**
 * Page script that rewrites tile URLs of every L.TileLayer. Runs before IITC core,
 * so it waits for Leaflet to assign window.L.
 * @returns {string}
 */
export const buildTileProxyScript = () => `(function () {
  if (window.__iitcTileProxy) return;
  window.__iitcTileProxy = true;

  var SCHEME = ${JSON.stringify(TILE_PROXY_SCHEME)};
  var HOSTS = ${JSON.stringify(TILE_PROXY_HOSTS)};

  function proxyUrl(url) {
    try {
      var u = new URL(url, location.href);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return url;
      var host = u.hostname;
      var proxied = HOSTS.some(function (h) {
        return host === h || host.slice(-h.length - 1) === '.' + h;
      });
      return proxied ? SCHEME + '://' + u.host + u.pathname + u.search : url;
    } catch (e) {
      return url;
    }
  }

  function install(L) {
    if (!L || !L.TileLayer || L.TileLayer.__iitcTileProxy) return;
    L.TileLayer.__iitcTileProxy = true;
    // Per instance, so subclasses with their own getTileUrl are covered too
    L.TileLayer.addInitHook(function () {
      var getTileUrl = this.getTileUrl;
      this.getTileUrl = function (coords) {
        return proxyUrl(getTileUrl.call(this, coords));
      };
    });
  }

  if (window.L) {
    install(window.L);
    return;
  }
  var leaflet;
  Object.defineProperty(window, 'L', {
    configurable: true,
    enumerable: true,
    get: function () {
      return leaflet;
    },
    set: function (value) {
      leaflet = value;
      install(value);
    },
  });
})();
`;
