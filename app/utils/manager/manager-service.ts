// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

/**
 * ManagerService - a service for working with lib-iitc-manager.
 *
 * Runs lib-iitc-manager on a background Worker (manager-worker.ts) and exposes
 * the same async API. Heavy work (plugin parsing, update fetching) runs off the
 * UI thread.
 */

import type { BackupParams, Channel, UserScript } from 'lib-iitc-manager';
import type { ManagerApi } from './manager-worker';
import type {
  ExportParams,
  IntervalKind,
  ManagerCallbacks,
  PluginAction,
  WorkerMessage,
  WorkerRequest,
} from './types';

interface PendingCall {
  resolve(result: unknown): void;
  reject(error: Error): void;
}

type CallbackHandlers = { [Name in keyof ManagerCallbacks]: ManagerCallbacks[Name] | null };

type Reply<Method extends keyof ManagerApi> = Promise<Awaited<ReturnType<ManagerApi[Method]>>>;

export class ManagerService {
  worker: Worker | null;
  nextId: number;
  pending: Map<number, PendingCall>;
  callbacks: CallbackHandlers;

  constructor() {
    this.worker = null;
    this.nextId = 1;
    this.pending = new Map();
    this.callbacks = {
      onInjectPlugin: null,
      onPluginEvent: null,
      onPluginsViewChanged: null,
      onUpdateStatusChanged: null,
    };
  }

  _ensureWorker(): Worker {
    if (this.worker) return this.worker;

    // String literal is required: nativescript-worker-loader rewrites it into a
    // bundled worker chunk at build time.
    this.worker = new Worker('./manager-worker.ts');

    this.worker.onmessage = (msg: MessageEvent<WorkerMessage>) => {
      const data: WorkerMessage = msg.data || {};

      // Manager callback forwarded from the worker
      if (data.callback) {
        this._dispatchCallback(data.callback, data.args || []);
        return;
      }

      // RPC response
      const entry = this.pending.get(data.id);
      if (!entry) return;
      this.pending.delete(data.id);

      if (data.error) {
        const error = new Error(data.error.message);
        if (data.error.name) error.name = data.error.name;
        if (data.error.stack) error.stack = data.error.stack;
        entry.reject(error);
      } else {
        entry.resolve(data.result);
      }
    };

    this.worker.onerror = error => {
      console.error('[ManagerService] Worker error:', error);
      // A fatal worker error means in-flight RPCs will never get a response;
      // reject them so callers don't hang. (Per-call errors are reported as
      // { id, error } messages and handled above, not here.)
      this._rejectAllPending(new Error(`Manager worker error: ${error?.message || error}`));
    };

    return this.worker;
  }

  _rejectAllPending(error: Error): void {
    for (const entry of this.pending.values()) {
      entry.reject(error);
    }
    this.pending.clear();
  }

  _call<Method extends keyof ManagerApi>(
    method: Method,
    ...args: Parameters<ManagerApi[Method]>
  ): Reply<Method> {
    const worker = this._ensureWorker();
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      worker.postMessage({ id, method, args } satisfies WorkerRequest);
    });
  }

  _dispatchCallback(name: keyof ManagerCallbacks, args: unknown[]): void {
    const cb = this.callbacks[name] as ((...args: unknown[]) => void) | null;
    if (cb) cb(...args);
  }

  async startup(): Reply<'startup'> {
    return this._call('startup');
  }

  async checkUpdates(force = false): Reply<'checkUpdates'> {
    return this._call('checkUpdates', force);
  }

  async getEnabledPluginScripts(): Reply<'getEnabledPluginScripts'> {
    return this._call('getEnabledPluginScripts');
  }

  async getUpdateChannel(): Reply<'getUpdateChannel'> {
    return this._call('getUpdateChannel');
  }

  async setUpdateChannel(channel: Channel): Reply<'setUpdateChannel'> {
    return this._call('setUpdateChannel', channel);
  }

  async getUpdateInterval(channel: IntervalKind): Reply<'getUpdateInterval'> {
    return this._call('getUpdateInterval', channel);
  }

  async setUpdateInterval(interval: number, channel: IntervalKind): Reply<'setUpdateInterval'> {
    return this._call('setUpdateInterval', interval, channel);
  }

  async getCustomChannelUrl(): Reply<'getCustomChannelUrl'> {
    return this._call('getCustomChannelUrl');
  }

  async setCustomChannelUrl(url: string): Reply<'setCustomChannelUrl'> {
    return this._call('setCustomChannelUrl', url);
  }

  async getPlugins(): Reply<'getPlugins'> {
    return this._call('getPlugins');
  }

  async managePlugin(uid: string, action: PluginAction): Reply<'managePlugin'> {
    return this._call('managePlugin', uid, action);
  }

  async addUserScripts(scripts: UserScript[]): Reply<'addUserScripts'> {
    return this._call('addUserScripts', scripts);
  }

  async exportBackup(params: ExportParams): Reply<'exportBackup'> {
    return this._call('exportBackup', params);
  }

  async inspectBackup(path: string): Reply<'inspectBackup'> {
    return this._call('inspectBackup', path);
  }

  async importBackup(path: string, params: Partial<BackupParams>): Reply<'importBackup'> {
    return this._call('importBackup', path, params);
  }

  setCallbacks(callbacks: Partial<ManagerCallbacks>): void {
    this.callbacks = { ...this.callbacks, ...callbacks };
  }

  cleanup(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this._rejectAllPending(new Error('ManagerService cleaned up'));
    this.callbacks = {
      onInjectPlugin: null,
      onPluginEvent: null,
      onPluginsViewChanged: null,
      onUpdateStatusChanged: null,
    };
  }
}

// Create singleton instance
export const managerService = new ManagerService();
