// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

import { fetchResource, parseMeta, type PluginMeta, type UserScript } from 'lib-iitc-manager';
import { toRaw } from 'vue';
import store from '@/store';

/**
 * Download plugin code from URL
 * @param url - Plugin URL
 */
export async function downloadPlugin(url: string): Promise<{ code: string; filename: string }> {
  // A string, since parseJSON is not set
  const { data: code } = (await fetchResource(url)) as { data: string | null };
  if (!code) {
    throw new Error('Failed to download plugin. Check the URL and try again.');
  }
  const filename = url.substr(url.lastIndexOf('/') + 1);
  return { code, filename };
}

/**
 * Validate plugin code and extract metadata.
 * @param code - Plugin JavaScript source code
 * @param filename - Original filename
 * @throws if code is not a valid userscript
 */
export function parsePlugin(code: string, filename?: string): UserScript {
  // Strip NUL bytes from FAT32/exFAT cluster-padding when reading files via Android ContentResolver
  code = code.replaceAll('\x00', '');

  const meta = parseMeta(code);
  if (!meta || !meta.name) {
    throw new Error('Invalid userscript. The file must contain a valid ==UserScript== header.');
  }

  if (filename) {
    meta.filename = filename;
  }

  return { meta, code };
}

/**
 * Install a previously parsed plugin into the store.
 * @param meta - Plugin metadata from parsePlugin
 * @param code - Plugin source code from parsePlugin
 */
export async function installPlugin(meta: PluginMeta, code: string): Promise<void> {
  await store.dispatch('manager/addUserScripts', [{ meta: toRaw(meta), code }]);
}
