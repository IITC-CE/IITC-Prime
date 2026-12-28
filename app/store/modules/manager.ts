// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

import { Application, Frame } from '@nativescript/core';
import { Toasty } from '@triniwiz/nativescript-toasty';
import { l } from '@nativescript-community/l';
import { managerService } from '@/utils/manager/manager-service';
import { managerErrorText, statusErrorText } from '@/utils/manager/error-text';
import type {
  BackupParams,
  Channel,
  CheckStatus,
  ManagePluginResult,
  PluginEventData,
  UpdateStatus,
  UserScript,
} from 'lib-iitc-manager';
import type { Dispatch } from 'vuex';
import type {
  ExportParams,
  IntervalKind,
  PluginAction,
  PluginInfo,
  PluginInfoDict,
} from '@/utils/manager/types';
import type { StoreModule } from '../types';
import { webviewService } from '@/utils/webview/webview-service';

export interface ManagerState {
  isInitialized: boolean;
  isRunning: boolean;
  plugins: PluginInfoDict;
  core: PluginInfo | null;
  lastPluginUpdate: number | null;
  currentChannel: Channel;
  customChannelUrl: string;
  // Null until the manager starts
  updateStatus: UpdateStatus | null;
}

let pendingWebViewReload: ReturnType<typeof setTimeout> | null = null;
let nextCheckTimer: ReturnType<typeof setTimeout> | null = null;

/** Without a daemon the library schedules no checks: run the next one in the foreground when due */
function scheduleNextCheck(status: UpdateStatus | null, dispatch: Dispatch) {
  clearTimeout(nextCheckTimer);
  if (Application.suspended || !status || status.internal.checking || status.external.checking) {
    return;
  }
  const wait = Math.min(status.internal.nextCheck, status.external.nextCheck) * 1000 - Date.now();
  // At least a second, so that a status that lags behind a check does not spin;
  // at most what setTimeout accepts, a longer delay fires at once
  const delay = Math.min(Math.max(wait, 1000), 2 ** 31 - 1);
  nextCheckTimer = setTimeout(() => dispatch('checkUpdates'), delay);
}

export const manager = {
  namespaced: true,

  state: (): ManagerState => ({
    isInitialized: false,
    isRunning: false,
    plugins: {},
    core: null,
    lastPluginUpdate: null,
    currentChannel: 'release',
    customChannelUrl: '',
    updateStatus: null,
  }),

  mutations: {
    SET_INITIALIZED(state, value: boolean) {
      state.isInitialized = value;
    },
    SET_RUNNING(state, value: boolean) {
      state.isRunning = value;
    },
    SET_PLUGINS(state, plugins: PluginInfoDict) {
      state.plugins = plugins;
      state.lastPluginUpdate = Date.now();
    },
    SET_CORE(state, core: PluginInfo | null) {
      state.core = core;
    },
    UPDATE_PLUGIN_STATUS(state, { uid, status }: { uid: string; status: PluginAction }) {
      if (state.plugins[uid]) {
        state.plugins[uid].status = status;
        state.lastPluginUpdate = Date.now();
      }
    },
    SET_CURRENT_CHANNEL(state, channel: Channel) {
      state.currentChannel = channel;
    },
    SET_CUSTOM_CHANNEL_URL(state, url: string) {
      state.customChannelUrl = url;
    },
    SET_UPDATE_STATUS(state, status: UpdateStatus) {
      state.updateStatus = status;
    },
  },

  actions: {
    /**
     * Initialize manager and setup event listeners
     */
    async run({ commit, dispatch }) {
      // A resume catches up on checks that came due while suspended
      Application.on(Application.suspendEvent, () => clearTimeout(nextCheckTimer));
      Application.on(Application.resumeEvent, () => dispatch('checkUpdates'));

      // Set callbacks for handling Manager events
      managerService.setCallbacks({
        onInjectPlugin: plugin => {
          dispatch('map/setInjectPlugin', plugin, { root: true });
        },
        onPluginEvent: event => {
          dispatch('handlePluginEvent', event);
        },
        onPluginsViewChanged: (plugins, core) => {
          commit('SET_PLUGINS', plugins);
          commit('SET_CORE', core);
        },
        onUpdateStatusChanged: status => {
          commit('SET_UPDATE_STATUS', status);
          scheduleNextCheck(status, dispatch);
        },
      });

      const data = await managerService.startup();

      commit('SET_RUNNING', data.isRunning);
      commit('SET_CURRENT_CHANNEL', data.currentChannel);
      commit('SET_CUSTOM_CHANNEL_URL', data.customChannelUrl);
      commit('SET_INITIALIZED', true);

      return data;
    },

    /**
     * Check for updates if a check is due, then re-arm the check timer
     */
    async checkUpdates({ state, dispatch }): Promise<{ success: boolean } | void> {
      try {
        return await managerService.checkUpdates(false);
      } catch (error) {
        console.error('Update check failed:', error);
      } finally {
        // A check that was not due sends no new status to reschedule from
        scheduleNextCheck(state.updateStatus, dispatch);
      }
    },

    /**
     * Force update check; the update status shows its result
     */
    async forceUpdate(): Promise<{ success: boolean } | void> {
      try {
        return await managerService.checkUpdates(true);
      } catch (error) {
        console.error('Force update failed:', error);
      }
    },

    async getEnabledPluginScripts() {
      return await managerService.getEnabledPluginScripts();
    },

    /**
     * Load update channel into state
     */
    async loadUpdateChannel({ commit }) {
      const channel = await managerService.getUpdateChannel();
      commit('SET_CURRENT_CHANNEL', channel);
      return channel;
    },

    /**
     * Set update channel
     */
    async setUpdateChannel({ commit, state }, channel: Channel) {
      commit('SET_CURRENT_CHANNEL', channel);

      try {
        return await managerService.setUpdateChannel(channel);
      } catch (error) {
        // Only revert if a newer selection hasn't already changed the channel
        if (state.currentChannel === channel) {
          const currentData = await managerService.getUpdateChannel();
          commit('SET_CURRENT_CHANNEL', currentData);
        }
        throw error;
      }
    },

    /**
     * Get update check interval for specified channel
     */
    async getUpdateInterval(_, channel: IntervalKind) {
      return await managerService.getUpdateInterval(channel);
    },

    /**
     * Set update check interval for a channel
     */
    async setUpdateInterval(_, { interval, channel }: { interval: number; channel: IntervalKind }) {
      return await managerService.setUpdateInterval(interval, channel);
    },

    /**
     * Load custom channel URL into state
     */
    async loadCustomChannelUrl({ commit }) {
      const url = await managerService.getCustomChannelUrl();
      commit('SET_CUSTOM_CHANNEL_URL', url);
      return url;
    },

    /**
     * Set custom channel URL
     */
    async setCustomChannelUrl({ commit }, url: string) {
      // Committed before the check, so that a newer edit compares with this URL
      commit('SET_CUSTOM_CHANNEL_URL', url);
      await managerService.setCustomChannelUrl(url);
    },

    /**
     * Load plugins into state
     */
    async loadPlugins({ commit }) {
      const { plugins, core } = await managerService.getPlugins();
      commit('SET_PLUGINS', plugins);
      commit('SET_CORE', core);
      return plugins;
    },

    /**
     * Enable/disable/delete plugin. Reports a failed enable with a toast
     */
    async managePlugin({ commit, state }, { uid, action }: { uid: string; action: PluginAction }) {
      // Optimistic UI update
      const previousStatus = state.plugins[uid]?.status;
      commit('UPDATE_PLUGIN_STATUS', { uid, status: action });

      let result: ManagePluginResult | undefined;
      try {
        result = await managerService.managePlugin(uid, action);
      } finally {
        // Revert on a worker error or a failed enable
        if (!result?.ok && previousStatus) {
          commit('UPDATE_PLUGIN_STATUS', { uid, status: previousStatus });
        }
      }

      if (!result.ok) {
        const name = state.plugins[uid]?.name ?? uid;
        // @ts-expect-error Narrowing by `ok` needs strictNullChecks
        const reason = managerErrorText(result.error);
        new Toasty({ text: l('plugins.toast.enable_failed', name, reason) }).show();
      }
      return result;
    },

    /**
     * Add user scripts (external plugins)
     */
    async addUserScripts(_, scripts: UserScript[]) {
      return await managerService.addUserScripts(scripts);
    },

    /**
     * Build a backup zip (settings/data/external selected by params).
     * Returns the temp file path and filename for sharing.
     */
    async exportBackup(_, params: ExportParams) {
      let webviewStorage: Record<string, string> = {};
      if (params.data) {
        try {
          const json = await webviewService.evaluate(
            '(function(){try{return JSON.stringify(Object.fromEntries(Object.entries(localStorage)))}catch(e){return "{}"}})()'
          );
          webviewStorage = JSON.parse(json || '{}');
        } catch (e) {
          // WebView not available - skip WebView localStorage
        }
      }
      return await managerService.exportBackup({ ...params, webviewStorage });
    },

    /**
     * Inspect a backup zip and report which sections it contains.
     */
    async inspectBackup(_, path: string) {
      return await managerService.inspectBackup(path);
    },

    /**
     * Restore a backup zip into storage according to params.
     */
    async importBackup(_, { path, params }: { path: string; params: Partial<BackupParams> }) {
      const result = await managerService.importBackup(path, params);

      if (result.webviewStorage && Object.keys(result.webviewStorage).length) {
        try {
          const entries = JSON.stringify(result.webviewStorage);
          await webviewService.evaluate(
            `(function(d){for(var k in d)localStorage.setItem(k,d[k])})(${entries})`
          );
        } catch (e) {
          // WebView not available - skip WebView localStorage restore
        }
      }

      return result;
    },

    /**
     * Handle plugin script changes from manager; statuses come with onPluginsViewChanged
     */
    handlePluginEvent({ dispatch }, event: PluginEventData) {
      // Reload WebView if user is on settings screen and plugin was changed or removed
      if (event.event === 'update' || event.event === 'remove') {
        const frame = Frame.topmost();
        if (frame?.backStack?.length > 0) {
          clearTimeout(pendingWebViewReload);
          pendingWebViewReload = setTimeout(() => {
            dispatch('ui/reloadWebView', null, { root: true });
          }, 500);
        }
      }
    },
  },

  getters: {
    /**
     * Check if Manager is initialized
     */
    isInitialized: state => state.isInitialized,

    /**
     * Check if Manager is running
     */
    isRunning: state => state.isRunning,

    /**
     * Get all plugins from Vuex state
     */
    plugins: state => state.plugins,

    /**
     * Get IITC core script
     */
    core: state => state.core,

    /**
     * Timestamp of last plugins update
     */
    lastPluginUpdate: state => state.lastPluginUpdate,

    /**
     * Only enabled plugins
     */
    enabledPlugins: state => {
      return Object.fromEntries(
        Object.entries(state.plugins).filter(([_, plugin]) => plugin.status === 'on')
      );
    },

    /**
     * Current update channel
     */
    currentChannel: state => state.currentChannel,

    /**
     * Custom channel URL
     */
    customChannelUrl: state => state.customChannelUrl,

    /**
     * Status of update checks from lib-iitc-manager, null until the manager starts
     */
    updateStatus: state => state.updateStatus,

    /**
     * Update check status of the current channel, null until the channel reaches the library
     */
    channelStatus: (state): CheckStatus | null =>
      state.updateStatus?.channel === state.currentChannel ? state.updateStatus.internal : null,

    /**
     * Why the last check of the current channel failed, empty if it did not
     */
    channelError: (_, getters: { channelStatus: CheckStatus | null }) =>
      statusErrorText(getters.channelStatus),
  },
} satisfies StoreModule<ManagerState>;
