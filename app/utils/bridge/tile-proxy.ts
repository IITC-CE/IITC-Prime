// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

import type { AWebView } from '@nativescript-community/ui-webview';
import { File, knownFolders, path } from '@nativescript/core';
import { buildTileProxyScript } from '@/utils/tile-proxy';

const TILE_PROXY_FILENAME = 'iitc-tile-proxy.js';

/**
 * Inject the tile proxy script directly via executeJavaScript.
 * Fallback for when the pre-registered script hasn't run yet.
 */
export const injectTileProxy = async (webview: AWebView): Promise<void> => {
  await webview.executeJavaScript(buildTileProxyScript());
};

/**
 * Write the tile proxy script to a file for registration via autoLoadJavaScriptFile
 * @returns Absolute path to the written file
 */
export const writeTileProxyFile = async (): Promise<string> => {
  const filePath = path.join(knownFolders.documents().path, TILE_PROXY_FILENAME);
  await File.fromPath(filePath).writeText(buildTileProxyScript());
  return filePath;
};
