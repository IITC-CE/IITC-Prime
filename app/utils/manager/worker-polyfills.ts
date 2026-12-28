// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

/**
 * Polyfills required inside NativeScript workers.
 *
 * The `setimmediate` package (a transitive dep of jszip via `lie`) misdetects
 * the worker as a browser main thread and calls the nonexistent
 * `global.attachEvent`, throwing at import time and killing the worker.
 * It early-returns when `global.setImmediate` exists, so we define it before
 * the jszip chain loads. Must be imported FIRST in the worker entry.
 */

if (typeof global.setImmediate !== 'function') {
  // @ts-expect-error The handle is a timer: it only goes to clearImmediate below
  global.setImmediate = (callback: (...args: unknown[]) => void, ...args: unknown[]) =>
    setTimeout(callback, 0, ...args);
  // @ts-expect-error The same handle
  global.clearImmediate = (handle: ReturnType<typeof setTimeout>) => clearTimeout(handle);
}
