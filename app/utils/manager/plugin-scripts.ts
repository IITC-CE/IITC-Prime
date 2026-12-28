// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

import { File, knownFolders, path } from '@nativescript/core';
import { GM_API_UID, sanitizeFileName } from 'lib-iitc-manager';
import { wrapWithInjectedGuard } from './plugin-injection';

export { PLUGINS_INJECTED_MAP } from './plugin-injection';

const PLUGINS_DIR = 'iitc-plugins';

const pluginsFolder = () => knownFolders.documents().getFolder(PLUGINS_DIR);
const pluginFilePath = (uid: string) =>
  path.join(pluginsFolder().path, `${sanitizeFileName(uid)}.js`);

export const pluginScriptName = (uid: string): string => `iitcPlugin:${uid}`;

export const writePluginScriptFile = async (uid: string, code: string): Promise<string> => {
  const filePath = pluginFilePath(uid);
  const needsGmApi = uid !== GM_API_UID;
  await File.fromPath(filePath).writeText(wrapWithInjectedGuard(uid, code, { needsGmApi }));
  return filePath;
};

export const readPluginScriptCode = async (filePath: string): Promise<string> =>
  File.fromPath(filePath).readText();

export const deletePluginScriptFile = async (uid: string): Promise<void> => {
  const filePath = pluginFilePath(uid);
  if (File.exists(filePath)) {
    await File.fromPath(filePath).remove();
  }
};
