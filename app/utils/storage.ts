// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

import {
  ApplicationSettings,
  File,
  Folder,
  isAndroid,
  knownFolders,
  path,
} from '@nativescript/core';
import type { StorageData, StorageValue } from 'lib-iitc-manager';
import { readTextFile, writeTextFile } from '@/utils/platform/text-file';

// Plugin and IITC code, megabytes in all, is kept in files: iOS settings over 4 MB lose writes
// made in quick succession, and Android parses its settings on the UI thread at app start.
export const isFileKey = (key: string): boolean =>
  /(^|_)iitc_core$|^iitc_core_user$|_plugins_local$|^plugins_user$/.test(key);

let folder: Folder | null = null;
const getFolder = (): Folder =>
  (folder ??= Folder.fromPath(
    isAndroid
      ? path.join(knownFolders.documents().path, 'storage')
      : path.join(knownFolders.ios.library().path, 'Application Support', 'storage')
  ));
export const fileKeyPath = (key: string): string => path.join(getFolder().path, key);

const readRaw = (key: string): string | null => {
  if (!isFileKey(key)) return ApplicationSettings.getString(key, null);
  const file = fileKeyPath(key);
  // Settings fallback for a key storage-migration.ts has not moved
  return File.exists(file) ? readTextFile(file) : ApplicationSettings.getString(key, null);
};

const writeRaw = (key: string, value: string | undefined): void => {
  if (!isFileKey(key)) {
    ApplicationSettings.setString(key, value);
  } else if (typeof value === 'string') {
    writeTextFile(fileKeyPath(key), value);
  } else {
    console.error(`value: '${value}' must be a string`);
  }
};

const allKeys = (): string[] => {
  const files = getFolder()
    .getEntitiesSync()
    .map(entity => entity.name)
    .filter(isFileKey);
  return [...new Set([...ApplicationSettings.getAllKeys(), ...files])];
};

export default {
  _one_to_array: function (key: string | string[]): string[] {
    if (typeof key === 'string') {
      key = [key];
    }
    return key;
  },
  _get_one(key: string): StorageValue {
    const value = readRaw(key);

    try {
      return JSON.parse(value);
    } catch (e) {
      return value;
    }
  },
  _set_one(key: string, value: StorageValue): void {
    if (typeof value !== 'string') {
      value = JSON.stringify(value);
    }
    writeRaw(key, value);
  },

  // @ts-expect-error the last branch returns nothing, but typed callers never reach it
  async get(keys?: string | string[] | null): Promise<StorageData> {
    if (keys === null || keys === undefined) {
      keys = allKeys();
    }
    keys = this._one_to_array(keys);
    if (Array.isArray(keys)) {
      const data: StorageData = {};
      keys.forEach(key => {
        data[key] = this._get_one(key);
      });
      return data;
    } else {
      console.error('Unexpected type of key when trying to get storage value: ' + typeof keys);
    }
  },
  async set(obj: StorageData): Promise<void> {
    if (typeof obj === 'object') {
      Object.entries(obj).forEach(entry => {
        const [key, value] = entry;
        this._set_one(key, value);
      });
    } else {
      console.error('Unexpected type of key when trying to set storage value: ' + typeof obj);
    }
  },
};
