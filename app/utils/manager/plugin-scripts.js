// Copyright (C) 2026 IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

import { File, knownFolders, path } from '@nativescript/core';
import { sanitizeFileName } from 'lib-iitc-manager';
import { PLUGINS_INJECTED_MAP, wrapWithInjectedGuard } from './plugin-injection';

export { PLUGINS_INJECTED_MAP, wrapWithInjectedGuard };

const PLUGINS_DIR = 'iitc-plugins';

const pluginsFolder = () => knownFolders.documents().getFolder(PLUGINS_DIR);
const pluginFilePath = uid => path.join(pluginsFolder().path, `${sanitizeFileName(uid)}.js`);

export const pluginScriptName = uid => `iitcPlugin:${uid}`;

export const writePluginScriptFile = async (uid, code) => {
  const filePath = pluginFilePath(uid);
  await File.fromPath(filePath).writeText(wrapWithInjectedGuard(uid, code));
  return filePath;
};

export const readPluginScriptCode = async filePath => File.fromPath(filePath).readText();

export const deletePluginScriptFile = async uid => {
  const filePath = pluginFilePath(uid);
  if (File.exists(filePath)) {
    await File.fromPath(filePath).remove();
  }
};
