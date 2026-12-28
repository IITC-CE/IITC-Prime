// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

// Plugin icons as small PNGs in the temp folder. An icon may be an image of any size, and a list
// decodes one per row: drawn as is, an 8000x8000 PNG takes 256 MB in every row that shows it.

import { File, Http, knownFolders, path } from '@nativescript/core';
import { rasterBase64, svgFromDataUri } from '@/utils/data-uri';
import {
  writeBase64File,
  writeRasterThumbnail,
  writeSvgThumbnail,
} from '@/utils/platform/icon-thumbnail';

// The largest plugin icon on screen, in the plugin sheet
const ICON_SIZE = 48;
const MAX_AGE = 30 * 24 * 60 * 60 * 1000;
// Rows reused while scrolling offline would otherwise download the icon on every bind
const RETRY_DELAY = 60 * 1000;
// Enough for an SVG with an embedded picture; anything larger is not tried as text
const MAX_SVG_BYTES = 5 * 1024 * 1024;

const folder = knownFolders.temp().getFolder('icon-cache');
// src -> thumbnail path, or null if it cannot be decoded
const ready = new Map<string, string | null>();
const pending = new Map<string, Promise<string | null>>();
// src -> time of the failed download
const failed = new Map<string, number>();

// Two 32-bit hashes, so that thousands of icons don't collide
const hash = (text: string): string => {
  let a = 0x811c9dc5;
  let b = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = (Math.imul(b, 31) + c) | 0;
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
};

const thumbnailPath = (src: string): string => path.join(folder.path, `${hash(src)}.png`);

const isSvgUrl = (url: string): boolean => /\.svg$/i.test(url.split(/[?#]/)[0]);

const resolveLocal = (src: string): string =>
  src.startsWith('~/') ? path.join(knownFolders.currentApp().path, src.slice(2)) : src;

// SVG markup in a file, or null
const readSvg = (filePath: string): string | null => {
  const file = File.fromPath(filePath);
  if (file.size > MAX_SVG_BYTES) return null;
  const text = file.readTextSync();
  return /<svg[\s>]/i.test(text) ? text : null;
};

const fromFile = (filePath: string, dest: string, forceSvg: boolean): boolean => {
  if (!forceSvg && writeRasterThumbnail(filePath, dest, ICON_SIZE)) return true;
  // Also an SVG served without the extension
  const svg = readSvg(filePath);
  return !!svg && writeSvgThumbnail(svg, dest, ICON_SIZE);
};

const createThumbnail = async (src: string): Promise<string | null> => {
  const dest = thumbnailPath(src);

  if (src.startsWith('data:')) {
    const svg = svgFromDataUri(src);
    if (svg) return writeSvgThumbnail(svg, dest, ICON_SIZE) ? dest : null;
    const base64 = rasterBase64(src);
    if (!base64) return null;
    const tmp = `${dest}.tmp`;
    try {
      const written = writeBase64File(base64, tmp);
      return written && writeRasterThumbnail(tmp, dest, ICON_SIZE) ? dest : null;
    } finally {
      if (File.exists(tmp)) File.fromPath(tmp).removeSync();
    }
  }

  if (/^\s*</.test(src)) {
    return writeSvgThumbnail(src, dest, ICON_SIZE) ? dest : null;
  }

  if (!/^https?:\/\//i.test(src)) {
    const local = resolveLocal(src);
    return File.exists(local) && fromFile(local, dest, isSvgUrl(local)) ? dest : null;
  }

  const tmp = `${dest}.tmp`;
  try {
    await Http.getFile(src, tmp);
    return fromFile(tmp, dest, isSvgUrl(src)) ? dest : null;
  } finally {
    if (File.exists(tmp)) File.fromPath(tmp).removeSync();
  }
};

/**
 * Thumbnail of a plugin icon if it is already made.
 * @param src URL, data URI or app path (`~/...`)
 * @returns The PNG path, null if the icon cannot be shown now, undefined if
 *   it has not been made yet
 */
export const getIcon = (src: string): string | null | undefined => {
  if (ready.has(src)) return ready.get(src);
  if (Date.now() - (failed.get(src) ?? -Infinity) < RETRY_DELAY) return null;
  const file = thumbnailPath(src);
  if (File.exists(file) && Date.now() - File.fromPath(file).lastModified.getTime() < MAX_AGE) {
    ready.set(src, file);
    return file;
  }
  return undefined;
};

/**
 * Makes the thumbnail of a plugin icon once, however many rows ask for it.
 * @returns The PNG path, or null if the icon cannot be shown
 */
export const loadIcon = (src: string): Promise<string | null> => {
  const known = getIcon(src);
  if (known !== undefined) return Promise.resolve(known);
  if (!pending.has(src)) {
    const task = createThumbnail(src)
      .then(
        file => {
          ready.set(src, file);
          return file;
        },
        // Retried later: a download fails offline and works once online
        (error): null => {
          console.error('Failed to load plugin icon:', error);
          failed.set(src, Date.now());
          return null;
        }
      )
      .finally(() => pending.delete(src));
    pending.set(src, task);
  }
  return pending.get(src);
};
