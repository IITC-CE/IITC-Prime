// Copyright (C) 2026 IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

import { File, knownFolders, path } from '@nativescript/core';
import { buildTileProxyScript } from '@/utils/tile-proxy';

const TILE_PROXY_FILENAME = 'iitc-tile-proxy.js';

/**
 * Inject the tile proxy script directly via executeJavaScript.
 * Fallback for when the pre-registered script hasn't run yet.
 */
export const injectTileProxy = async webview => {
  await webview.executeJavaScript(buildTileProxyScript());
};

/**
 * Write the tile proxy script to a file for registration via autoLoadJavaScriptFile
 * @returns {Promise<string>} Absolute path to the written file
 */
export const writeTileProxyFile = async () => {
  const filePath = path.join(knownFolders.documents().path, TILE_PROXY_FILENAME);
  await File.fromPath(filePath).writeText(buildTileProxyScript());
  return filePath;
};
