// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

import type {
  BackupParams,
  Channel,
  Plugin,
  PluginEventData,
  UpdateStatus,
} from 'lib-iitc-manager';

/** What `managePlugin` does; the store shows it as the status until the worker answers */
export type PluginAction = 'on' | 'off' | 'delete';

/** A plugin without its code, which stays in the worker */
export type PluginInfo = {
  [Key in keyof Plugin as Exclude<Key, 'code' | 'status'>]: Plugin[Key];
} & { status?: PluginAction; code?: never };

export type PluginInfoDict = Record<string, PluginInfo>;

/** Update checks with an interval of their own: each channel and the external plugins */
export type IntervalKind = Channel | 'external';

/** What goes into a backup, with the WebView's localStorage read on the UI thread */
export interface ExportParams extends Partial<BackupParams> {
  webviewStorage?: Record<string, string>;
}

/** A plugin script the worker has written to disk */
export interface PluginScriptFile {
  uid: string;
  filePath: string;
}

/** A script to register for every page load */
export interface EnabledPluginScript extends PluginScriptFile {
  hash: string;
}

/** A registered script; a null hash forces it to be registered again */
export interface RegisteredPluginScript {
  uid: string;
  hash: string | null;
}

/** Manager events the worker forwards to the UI thread */
export interface ManagerCallbacks {
  onInjectPlugin(script: PluginScriptFile): void;
  onPluginEvent(event: PluginEventData): void;
  onPluginsViewChanged(plugins: PluginInfoDict, core: PluginInfo | null): void;
  onUpdateStatusChanged(status: UpdateStatus): void;
}

export interface WorkerRequest {
  id: number;
  method: string;
  args?: unknown[];
}

export interface WorkerError {
  message: string;
  name?: string;
  stack?: string;
}

/** An answer to a request, or a forwarded callback */
export interface WorkerMessage {
  id?: number;
  result?: unknown;
  error?: WorkerError;
  callback?: keyof ManagerCallbacks;
  args?: unknown[];
}
