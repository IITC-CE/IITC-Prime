// Copyright (C) 2026 IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

import { isIOS, Utils } from '@nativescript/core';
import { TILE_PROXY_HOSTS, TILE_PROXY_SCHEME, tileProxyUserAgent } from '@/utils/tile-proxy';

const CACHE_LIMIT_BYTES = 200 * 1024 * 1024;

let handler = null;
let handlers = null;

// @nativescript/appversion needs Application.android.context, which may not be set yet here
const appVersionName = () => {
  if (isIOS) {
    return NSBundle.mainBundle.objectForInfoDictionaryKey('CFBundleShortVersionString');
  }
  const context = Utils.android.getApplicationContext();
  return context.getPackageManager().getPackageInfo(context.getPackageName(), 0).versionName;
};

// Tiles are served natively: JS on the UI thread would hold every tile behind the app's own work
function createHandler(userAgent) {
  if (isIOS) {
    const caches = NSFileManager.defaultManager.URLsForDirectoryInDomains(
      NSSearchPathDirectory.CachesDirectory,
      NSSearchPathDomainMask.UserDomainMask
    ).firstObject;
    return TileSchemeHandler.alloc().initWithCacheDirectoryCapacityUserAgentHosts(
      caches.URLByAppendingPathComponent('tile-cache'),
      CACHE_LIMIT_BYTES,
      userAgent,
      TILE_PROXY_HOSTS
    );
  }
  const hosts = Array.create(java.lang.String, TILE_PROXY_HOSTS.length);
  TILE_PROXY_HOSTS.forEach((host, i) => (hosts[i] = host));
  const context = Utils.android.getApplicationContext();
  return new org.exarhteam.iitcprime.TileFetcher(
    new java.io.File(context.getCacheDir(), 'tile-cache'),
    CACHE_LIMIT_BYTES,
    userAgent,
    hosts
  );
}

/**
 * WebView scheme handlers that fetch TILE_PROXY_SCHEME tiles with the app's User-Agent
 * @returns {Object<string, any>} TileSchemeHandler on iOS, TileFetcher on Android
 */
export function tileProxySchemeHandlers() {
  if (handlers) return handlers;
  handler = createHandler(tileProxyUserAgent(appVersionName()));
  handlers = { [TILE_PROXY_SCHEME]: handler };
  return handlers;
}

export function clearTileProxyCache() {
  try {
    handler?.clear();
  } catch (error) {
    console.error('[TileProxy] Failed to clear cache:', error);
  }
}
