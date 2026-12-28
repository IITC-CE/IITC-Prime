// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

// Whole-file text I/O for values of several megabytes. Android reads bytes and decodes them in one
// call: File.readTextSync takes over 100 ms for 3 MB there.

import { isAndroid } from '@nativescript/core';

/**
 * @param filePath An existing UTF-8 file
 */
export const readTextFile = (filePath: string): string => {
  if (!isAndroid) {
    return String(NSString.stringWithContentsOfFileEncodingError(filePath, NSUTF8StringEncoding));
  }
  const file = new java.io.RandomAccessFile(filePath, 'r');
  try {
    const bytes = Array.create('byte', file.length());
    file.readFully(bytes);
    return String(new java.lang.String(bytes, 'UTF-8'));
  } finally {
    file.close();
  }
};

/**
 * Replaces the file in one step, so a crash leaves either the old text or the new one.
 */
export const writeTextFile = (filePath: string, text: string): void => {
  if (!isAndroid) {
    NSString.stringWithString(text).writeToFileAtomicallyEncodingError(
      filePath,
      true,
      NSUTF8StringEncoding
    );
    return;
  }
  const tmp = `${filePath}.tmp`;
  const out = new java.io.FileOutputStream(tmp);
  try {
    out.write(new java.lang.String(text).getBytes('UTF-8'));
    out.getFD().sync();
  } finally {
    out.close();
  }
  if (!new java.io.File(tmp).renameTo(new java.io.File(filePath))) {
    throw new Error(`Failed to replace ${filePath}`);
  }
};
