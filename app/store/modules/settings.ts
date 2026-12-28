// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

import storage from '@/utils/storage';

import type { StoreModule } from '../types';

// A type alias: an interface is not assignable to StorageValue
export type SettingsState = {
  desktopMode: boolean;
  zoomControl: boolean;
  fakeUserAgent: boolean;
  persistentZoom: boolean;
  showLocation: boolean;
};

export const settings = {
  namespaced: true,

  state: (): SettingsState => ({
    // UI settings
    desktopMode: false,
    zoomControl: false,
    fakeUserAgent: false,

    // Location settings
    persistentZoom: false,
    showLocation: false,
  }),

  mutations: {
    SET_SETTING(state, { key, value }: { key: keyof SettingsState; value: boolean }) {
      state[key] = value;
    },

    LOAD_SETTINGS(state, settings: Partial<SettingsState>) {
      // Apply saved settings to state
      Object.keys(settings).forEach((key: keyof SettingsState) => {
        if (key in state) {
          state[key] = settings[key];
        }
      });
    },
  },

  actions: {
    /**
     * Initialize settings by loading from storage
     */
    async initSettings({ commit, dispatch }) {
      try {
        const data = await storage.get('app_settings');
        if (data && data.app_settings) {
          commit('LOAD_SETTINGS', data.app_settings);

          // Apply settings that require immediate action
          await dispatch('applySettings');
        }
      } catch (error) {
        console.error('Failed to load settings:', error);
      }
    },

    /**
     * Save a single setting
     */
    async setSetting(
      { commit, dispatch, state },
      { key, value }: { key: keyof SettingsState; value: boolean }
    ) {
      commit('SET_SETTING', { key, value });

      // Persist to storage
      await storage.set({ app_settings: state });

      // Apply settings that need immediate effect
      await dispatch('applySettings', [key]);
    },

    /**
     * Save all settings (bulk update)
     */
    async saveSettings({ state }) {
      await storage.set({ app_settings: state });
    },

    /**
     * Apply settings that require immediate action
     */
    async applySettings({ state, dispatch }, changedKeys: (keyof SettingsState)[] = []) {
      // Location display changed
      if (changedKeys.length === 0 || changedKeys.includes('showLocation')) {
        await dispatch('map/setLocationTracking', state.showLocation, { root: true });
      }
      // Zoom control changed - reload WebView
      if (changedKeys.includes('zoomControl')) {
        await dispatch('ui/reloadWebView', null, { root: true });
      }
    },

    /**
     * Reset settings to default values
     */
    async resetSettings({ commit, dispatch }) {
      const defaultSettings = {
        desktopMode: false,
        zoomControl: false,
        fakeUserAgent: false,
        persistentZoom: false,
        showLocation: false,
      };

      commit('LOAD_SETTINGS', defaultSettings);
      await dispatch('saveSettings');
      await dispatch('applySettings');
    },

    /**
     * Update showLocation setting from manager plugin toggle
     */
    async updateShowLocationFromManager({ state, dispatch }, isEnabled: boolean) {
      try {
        if (state.showLocation !== isEnabled) {
          await dispatch('setSetting', { key: 'showLocation', value: isEnabled });
        }
      } catch (error) {
        console.error('Failed to update showLocation setting from plugin:', error);
      }
    },
  },

  getters: {
    // Quick access getters
    isDesktopMode: state => state.desktopMode,
    isZoomControl: state => state.zoomControl,
    isFakeUserAgent: state => state.fakeUserAgent,
    isPersistentZoom: state => state.persistentZoom,
    isShowLocation: state => state.showLocation,
  },
} satisfies StoreModule<SettingsState>;
