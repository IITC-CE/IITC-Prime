// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

import { INGRESS_INTEL_MAP, DEMO_INTEL_MAP, isDemoUrl } from '@/utils/url-config';

import type { ScreenInsets } from '@/utils/platform/ui';
import type { StoreModule } from '../types';

export type PanelName = 'quick' | 'search' | 'layers';
export type PanelPosition = 'BOTTOM' | 'MIDDLE' | 'TOP' | 'HIDDEN';

interface PanelState {
  isOpen: boolean;
  position: PanelPosition;
  positionValue: number;
}

export type PendingPlugin =
  { type: 'url'; value: string } | { type: 'file'; code: string; filename: string };

export interface UiState {
  panelWidth: number;
  availableWidth: number;
  isWebviewLoaded: boolean;
  isIitcLoaded: boolean;
  progress: number;
  isDebugActive: boolean;
  currentUrl: string;
  demoWelcomePending: boolean;
  mapStateBarHeight: number;
  activePanel: PanelName | null;
  panelState: PanelState;
  panelCommand: { action: '' | 'open' | 'close'; timestamp: number };
  screenSafeArea: ScreenInsets;
  isKeyboardOpen: boolean;
  isMapDark: boolean;
  isMainPageFocused: boolean;
  pendingPlugin: PendingPlugin | null;
}

export const ui = {
  namespaced: true,
  state: (): UiState => ({
    panelWidth: 0,
    availableWidth: 0,
    isWebviewLoaded: false,
    isIitcLoaded: false,
    progress: 0,
    isDebugActive: false,
    currentUrl: INGRESS_INTEL_MAP,

    // Set on demo activation; consumed once at the next demo boot to show the
    // welcome dialog (see consumeDemoWelcome).
    demoWelcomePending: false,

    // Panel configuration
    mapStateBarHeight: 46,

    // Active panel in sliding panel
    activePanel: 'quick',

    // Panel state
    panelState: {
      isOpen: false,
      position: 'BOTTOM', // Current position name for compatibility
      positionValue: 0, // Current position value for compatibility
    },

    // Panel command for programmatic control
    panelCommand: {
      action: '',
      timestamp: 0,
    },

    // Raw OS/screen safe area insets (status bar, nav bar, home indicator, notch) in DIPs.
    // Used for native element positioning. WebView CSS vars use the webviewSafeArea getter.
    screenSafeArea: { top: 0, bottom: 0, left: 0, right: 0 },

    isKeyboardOpen: false,

    // Active base map theme
    isMapDark: true,

    isMainPageFocused: true,

    // Pending plugin to install (from file intent or URL)
    pendingPlugin: null,
  }),

  getters: {
    // WebView bottom padding: panel height when panel is on side (tablet landscape), else small gap above panel
    webViewBottomInset: state => {
      const PANEL_CLOSED_HEIGHT = 110;
      const isPanelOnSide = state.panelWidth > 0 && state.panelWidth < state.availableWidth;
      return isPanelOnSide ? PANEL_CLOSED_HEIGHT : 10;
    },

    // Computed WebView safe area insets: screen insets adjusted for panel layout.
    // When keyboard is open, bottom is 0: WebView is already above keyboard, no panel to avoid.
    // When panel is hidden, bottom equals system nav bar height
    webviewSafeArea: (state, getters: { webViewBottomInset: number }): ScreenInsets => {
      let bottom: number;
      if (state.isKeyboardOpen) {
        bottom = 0;
      } else if (state.panelState.position === 'HIDDEN') {
        bottom = state.screenSafeArea.bottom;
      } else {
        bottom = getters.webViewBottomInset;
      }
      return {
        top: state.screenSafeArea.top,
        bottom,
        left: state.screenSafeArea.left,
        right: state.screenSafeArea.right,
      };
    },
  },

  mutations: {
    SET_PANEL_WIDTH(state, width: number) {
      state.panelWidth = width;
    },
    SET_AVAILABLE_WIDTH(state, width: number) {
      state.availableWidth = width;
    },
    SET_WEBVIEW_LOADED(state, status: boolean) {
      state.isWebviewLoaded = status;
    },
    SET_IITC_LOADED(state, status: boolean) {
      state.isIitcLoaded = status;
    },
    SET_PROGRESS(state, progress: number) {
      state.progress = progress;
    },
    SET_DEBUG_MODE(state, isActive: boolean) {
      state.isDebugActive = isActive;
    },
    SET_CURRENT_URL(state, url: string) {
      state.currentUrl = url;
    },
    SET_DEMO_WELCOME_PENDING(state, pending: boolean) {
      state.demoWelcomePending = pending;
    },

    // Set active panel in sliding panel with validation
    SET_ACTIVE_PANEL(state, panelName: PanelName | null) {
      const validPanels = ['quick', 'search', 'layers', null];
      state.activePanel = validPanels.includes(panelName) ? panelName : 'quick';
    },

    // Send command to panel
    SEND_PANEL_COMMAND(state, action: 'open' | 'close') {
      state.panelCommand = {
        action,
        timestamp: Date.now(),
      };
    },

    // Update panel state - single property
    UPDATE_PANEL_STATE<Key extends keyof PanelState>(
      state: UiState,
      { key, value }: { key: Key; value: PanelState[Key] }
    ) {
      if (key in state.panelState) {
        state.panelState[key] = value;
      }
    },

    SET_KEYBOARD_OPEN(state, isOpen: boolean) {
      state.isKeyboardOpen = isOpen;
    },

    SET_MAP_DARK(state, isDark: boolean) {
      state.isMapDark = isDark;
    },

    SET_PENDING_PLUGIN(state, plugin: PendingPlugin | null) {
      state.pendingPlugin = plugin;
    },

    SET_MAIN_PAGE_FOCUSED(state, active: boolean) {
      state.isMainPageFocused = active;
    },

    SET_SCREEN_SAFE_AREA(state, { top, bottom, left, right }: Partial<ScreenInsets> = {}) {
      if (top !== undefined) state.screenSafeArea.top = top;
      if (bottom !== undefined) state.screenSafeArea.bottom = bottom;
      if (left !== undefined) state.screenSafeArea.left = left;
      if (right !== undefined) state.screenSafeArea.right = right;
    },
  },

  actions: {
    setLayoutDimensions(
      { commit },
      { panelWidth, availableWidth }: { panelWidth: number; availableWidth: number }
    ) {
      commit('SET_PANEL_WIDTH', panelWidth);
      commit('SET_AVAILABLE_WIDTH', availableWidth);
    },
    async setWebviewLoaded({ commit, dispatch }, status: boolean) {
      commit('SET_WEBVIEW_LOADED', status);
      // Reset IITC load status, portal status and map status when webview reloads
      if (!status) {
        dispatch('setIitcLoaded', false);
        await dispatch('map/setPortalStatus', null, { root: true });
        await dispatch('map/setMapStatus', null, { root: true });
        await dispatch('map/resetHighlighters', null, { root: true });
      }
    },
    setProgress({ commit }, progress: number) {
      commit('SET_PROGRESS', progress);
    },
    // AppWebView acts on these two
    reloadWebView(_: unknown, url?: string | null) {},
    reloadIITC(_: unknown, clearCache: boolean) {},
    setMainPageFocused({ commit }, active: boolean) {
      commit('SET_MAIN_PAGE_FOCUSED', active);
    },
    setIitcLoaded({ commit }, status: boolean) {
      commit('SET_IITC_LOADED', status);
    },
    iitcBootFinished({ dispatch }) {
      dispatch('setIitcLoaded', true);
    },
    toggleDebugMode({ commit, state }) {
      commit('SET_DEBUG_MODE', !state.isDebugActive);
    },
    setCurrentUrl({ commit }, url: string) {
      commit('SET_CURRENT_URL', url);
    },

    // Points the WebView home URL at the demo server.
    // Auto-disabled on return to the real intel host.
    enableDemoMode({ commit, dispatch }) {
      commit('SET_DEMO_WELCOME_PENDING', true);
      dispatch('setCurrentUrl', DEMO_INTEL_MAP);
    },

    // Returns true once per demo activation, when IITC boots on the demo host,
    // to trigger the demo welcome dialog. Guards against a stale flag firing on
    // the real intel host if the user left the demo before it booted.
    consumeDemoWelcome({ state, commit }) {
      if (state.demoWelcomePending && isDemoUrl(state.currentUrl)) {
        commit('SET_DEMO_WELCOME_PENDING', false);
        return true;
      }
      return false;
    },

    // Set active panel
    setActivePanel({ commit }, panelName: PanelName | null) {
      commit('SET_ACTIVE_PANEL', panelName);
    },

    // Set panel open state
    setPanelOpenState({ commit }, isOpen: boolean) {
      commit('UPDATE_PANEL_STATE', { key: 'isOpen', value: isOpen });
    },

    // Set panel position
    setPanelPosition({ commit }, { position, value }: { position: PanelPosition; value?: number }) {
      commit('UPDATE_PANEL_STATE', { key: 'position', value: position });

      if (value !== undefined) {
        commit('UPDATE_PANEL_STATE', { key: 'positionValue', value });
      }
    },

    // Switch active panel and open if needed
    switchPanel({ commit, dispatch, state }, panelName: PanelName) {
      // If panel is closed, always open it with the specified panel
      if (!state.panelState.isOpen) {
        dispatch('setPanelOpenState', true);
        commit('SET_ACTIVE_PANEL', panelName || 'quick');
        commit('SEND_PANEL_COMMAND', 'open');
        return;
      }

      // If same panel, just deactivate
      if (state.activePanel === panelName) {
        commit('SET_ACTIVE_PANEL', null);
        return;
      }

      // Set active panel
      commit('SET_ACTIVE_PANEL', panelName);
    },

    // Close panel
    closePanel({ commit, dispatch }) {
      dispatch('setPanelOpenState', false);
      commit('SET_ACTIVE_PANEL', 'quick');
      commit('SEND_PANEL_COMMAND', 'close');
    },

    setKeyboardOpen({ commit }, isOpen: boolean) {
      commit('SET_KEYBOARD_OPEN', isOpen);
    },

    setMapDarkMode({ commit }, isDark: boolean) {
      commit('SET_MAP_DARK', !!isDark);
    },

    setPendingPlugin({ commit }, plugin: PendingPlugin) {
      commit('SET_PENDING_PLUGIN', plugin);
    },

    clearPendingPlugin({ commit }) {
      commit('SET_PENDING_PLUGIN', null);
    },

    // Update raw OS/screen safe area insets; pass only the values you want to update
    setScreenSafeArea({ commit }, insets: Partial<ScreenInsets>) {
      commit('SET_SCREEN_SAFE_AREA', insets);
    },
  },
} satisfies StoreModule<UiState>;
