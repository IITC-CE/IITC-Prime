// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

// Versions up to 1.3.0 kept plugin and IITC code in the settings. Remove this module a few
// releases later, with its call in the manager worker and the settings fallback in storage.ts.

import { ApplicationSettings, File } from '@nativescript/core';
import { fileKeyPath, isFileKey } from '@/utils/storage';
import { writeTextFile } from '@/utils/platform/text-file';

// Runs in the manager worker before the manager starts. A file already there is newer than the
// settings copy. A key that fails to move stays in the settings until the next launch.
export const moveCodeToFiles = (): void => {
  for (const key of ApplicationSettings.getAllKeys()) {
    if (!isFileKey(key)) continue;
    try {
      const file = fileKeyPath(key);
      if (!File.exists(file)) {
        const value = ApplicationSettings.getString(key, null);
        if (typeof value !== 'string') continue;
        writeTextFile(file, value);
      }
      ApplicationSettings.remove(key);
    } catch (error) {
      console.error(`Failed to move ${key} to a file:`, error);
    }
  }
};
