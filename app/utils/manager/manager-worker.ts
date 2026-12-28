// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

/**
 * manager-worker - runs lib-iitc-manager on a background thread.
 *
 * The real Manager instance lives here so its heavy work (plugin parsing,
 * wrapPluginCode, update fetching) does not block the single UI thread.
 * The main thread talks to it through a small RPC protocol via postMessage:
 *
 *   main -> worker:  { id, method, args }
 *   worker -> main:  { id, result }                (resolves the RPC promise)
 *                    { id, error }                 (rejects the RPC promise)
 *                    { callback, args }            (a Manager callback fired)
 *
 * Note: NativeScript workers pass JSON-serializable data by copy only.
 * Plugin code never crosses the boundary: getEnabledPluginScripts and the
 * injectPlugin callback both write scripts to disk and return paths; getPlugins
 * / onPluginsViewChanged strip `code` from metadata.
 */

import '@nativescript/core/globals';
import './worker-polyfills';
import { knownFolders, path as fsPath, getFileAccess, isAndroid } from '@nativescript/core';
import {
  Manager,
  wrapPluginCode,
  GM_API_UID,
  type BackupParams,
  type Channel,
  type Plugin,
  type PluginDict,
  type UserScript,
} from 'lib-iitc-manager';
import storage from '@/utils/storage';
import { moveCodeToFiles } from '@/utils/storage-migration';
import { writePluginScriptFile } from './plugin-scripts';
import { scriptHash } from './plugin-injection';
import type {
  EnabledPluginScript,
  ExportParams,
  IntervalKind,
  ManagerCallbacks,
  PluginAction,
  PluginInfo,
  PluginInfoDict,
  WorkerMessage,
  WorkerRequest,
} from './types';
import {
  createBackupZip,
  parseBackupZip,
  getBackupInfo,
  backupFilename,
  type AppBackupData,
} from '@/utils/backup';

interface WorkerScope {
  postMessage(message: WorkerMessage): void;
  onmessage: ((msg: MessageEvent<WorkerRequest>) => void) | null;
  onerror: ((error: Event | string) => boolean) | null;
}

// Worker global scope (NativeScript exposes onmessage/postMessage on global).
const ctx: WorkerScope = global;

let manager: Manager | null = null;

// Embedded at build time - see scripts/fetch-iitc-fallback-core.js.
// May be '' if the build machine had no network; the library treats that as "nothing to seed".
const FALLBACK_CORE = __IITC_FALLBACK_CORE__;

const stripCode = (plugin: Plugin | null): PluginInfo | null => {
  if (!plugin) return plugin as null;
  const { code, ...meta } = plugin;
  return meta;
};

const stripCodeMap = (plugins: PluginDict): PluginInfoDict => {
  const out: PluginInfoDict = {};
  for (const uid in plugins) out[uid] = stripCode(plugins[uid]);
  return out;
};

const emitCallback = <Name extends keyof ManagerCallbacks>(
  callback: Name,
  args: Parameters<ManagerCallbacks[Name]>
): void => {
  ctx.postMessage({ callback, args });
};

const getManager = (): Manager => {
  if (manager) {
    return manager;
  }

  moveCodeToFiles();
  manager = new Manager({
    storage: {
      async get(keys) {
        return await storage.get(keys);
      },
      async set(obj) {
        await storage.set(obj);
      },
    },
    gmApi: {
      bridgeAdapterCode: `
        window.__iitc_gm_bridge__ = {
          send(data) {
            window.nsWebViewBridge.emit('gmBridgeRequest', JSON.stringify(data));
          },
          onResponse(cb) {
            window.addEventListener('gmBridgeResponse', function(e) { cb(e.detail); });
          }
        };
      `,
    },
    appName: 'IITC Prime',
    fallbackCore: FALLBACK_CORE,
    injectPlugin: async plugin => {
      // Write to disk so plugin code never crosses the worker boundary via postMessage
      if (!plugin || !plugin.code) return;
      const filePath = await writePluginScriptFile(plugin.uid, plugin.code);
      emitCallback('onInjectPlugin', [{ uid: plugin.uid, filePath }]);
    },
    onPluginEvent: event => {
      emitCallback('onPluginEvent', [event]);
    },
    onUpdateStatusChanged: status => {
      emitCallback('onUpdateStatusChanged', [status]);
    },
    onPluginsViewChanged: view => {
      emitCallback('onPluginsViewChanged', [
        stripCodeMap(view.plugins),
        stripCode(view.core) || null,
      ]);
    },
    useFetchHeadMethod: false,
    isDaemon: false,
  });

  return manager;
};

// Reads a file as an ArrayBuffer for JSZip. Android's content:// read resolves
// a native ByteBuffer rather than an ArrayBuffer, so normalize it.
const readBackupBuffer = async (path: string): Promise<ArrayBuffer> => {
  const buffer = await getFileAccess().readBufferAsync(path);
  return buffer instanceof ArrayBuffer ? buffer : ArrayBuffer.from(buffer);
};

const handlers = {
  async startup() {
    const m = getManager();
    await m.run();
    const channel = m.channel;
    const customUrl = m.networkHost?.custom ?? '';
    return { isRunning: true, currentChannel: channel, customChannelUrl: customUrl };
  },

  async checkUpdates(force = false) {
    await getManager().checkUpdates(force);
    return { success: true };
  },

  async getEnabledPluginScripts() {
    const m = getManager();
    const plugins = await m.getEnabledPlugins();
    const scripts: EnabledPluginScript[] = [];
    for (const uid in plugins) {
      const plugin = plugins[uid];
      if (!plugin || !plugin.code) continue;
      // GM API component is injected as-is; everything else gets GM bindings.
      const code = uid === GM_API_UID ? plugin.code : wrapPluginCode(plugin, m.sourceUrlPrefix);
      const filePath = await writePluginScriptFile(uid, code);
      scripts.push({ uid, filePath, hash: scriptHash(code) });
    }
    return scripts;
  },

  async getUpdateChannel() {
    const m = getManager();
    await m.ready;
    return m.channel;
  },

  async setUpdateChannel(channel: Channel) {
    await getManager().setChannel(channel);
    const interval = await getManager().getUpdateCheckInterval(channel);
    return { currentChannel: channel, interval };
  },

  async getUpdateInterval(channel: IntervalKind) {
    return await getManager().getUpdateCheckInterval(channel);
  },

  async setUpdateInterval(interval: number, channel: IntervalKind) {
    await getManager().setUpdateCheckInterval(interval, channel);
    return { success: true };
  },

  async getCustomChannelUrl() {
    const m = getManager();
    await m.ready;
    return m.networkHost?.custom ?? '';
  },

  async setCustomChannelUrl(url: string) {
    await getManager().setCustomChannelUrl(url);
    return { customChannelUrl: url };
  },

  async getPlugins() {
    const view = await getManager().getPluginsView();
    return { plugins: stripCodeMap(view.plugins), core: stripCode(view.core) || null };
  },

  async managePlugin(uid: string, action: PluginAction) {
    return await getManager().managePlugin(uid, action);
  },

  async addUserScripts(scripts: UserScript[]) {
    return await getManager().addUserScripts(scripts);
  },

  /**
   * Builds a backup zip and writes it to a temp file.
   * Plugin code stays inside the worker; only the file path crosses back.
   */
  async exportBackup(params: ExportParams) {
    const backup: AppBackupData = await getManager().getBackupData(params);

    if (params.data && params.webviewStorage && Object.keys(params.webviewStorage).length) {
      backup.data.webview_storage = params.webviewStorage;
    }

    const base64 = await createBackupZip(backup);

    const filename = backupFilename();
    const filePath = fsPath.join(knownFolders.temp().path, filename);
    const fileAccess = getFileAccess();

    // The native file write needs a real byte[]/NSData, which we get by decoding
    // base64. Handing it the zip as an ArrayBuffer instead would marshal to a
    // DirectByteBuffer and crash the native byte[] write on Android.
    if (isAndroid) {
      const bytes = android.util.Base64.decode(base64, android.util.Base64.NO_WRAP);
      await fileAccess.writeAsync(filePath, bytes);
    } else {
      const data = NSData.alloc().initWithBase64EncodedStringOptions(
        base64,
        0 as NSDataBase64DecodingOptions
      );
      await fileAccess.writeAsync(filePath, data);
    }

    return { path: filePath, filename };
  },

  /**
   * Reads a backup zip and reports which sections it contains, so the UI can
   * enable only the relevant import options.
   */
  async inspectBackup(path: string) {
    const backup = await parseBackupZip(await readBackupBuffer(path));
    return getBackupInfo(backup);
  },

  /**
   * Restores manager-owned backup data (settings, plugin data, external plugin files)
   * according to the given params. Returns webview_storage so the main thread can
   * apply it to WebView localStorage.
   */
  async importBackup(path: string, params: Partial<BackupParams>) {
    const backup = await parseBackupZip(await readBackupBuffer(path));
    await getManager().setBackupData(params, backup);

    const webviewStorage =
      params.data && backup.data?.webview_storage ? backup.data.webview_storage : null;

    return { success: true, webviewStorage };
  },
};

/** The calls ManagerService can make */
export type ManagerApi = typeof handlers;

ctx.onmessage = async msg => {
  const { id, method, args = [] } = msg.data || {};
  const handler = (handlers as Record<string, (...args: unknown[]) => Promise<unknown>>)[method];

  if (!handler) {
    ctx.postMessage({ id, error: { message: `Unknown manager method: ${method}` } });
    return;
  }

  try {
    const result = await handler(...args);
    ctx.postMessage({ id, result });
  } catch (error) {
    ctx.postMessage({
      id,
      error: {
        message: error?.message || String(error),
        name: error?.name,
        stack: error?.stack,
      },
    });
  }
};

ctx.onerror = error => {
  console.error('[ManagerWorker] Uncaught error:', error);
  // Returning true marks the error as handled so the worker is not torn down.
  return true;
};
