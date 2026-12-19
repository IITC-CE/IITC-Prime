// Copyright (C) 2021-2026 IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

<template>
  <BaseWebView
    ref="baseWebView"
    :src="webviewSrc"
    :checkUrls="true"
    @webview-loaded="onWebViewLoaded"
    @load-started="onLoadStarted"
    @load-finished="onLoadFinished"
    @popup-navigate="handlePopupNavigate"
    @external-url="handleExternalUrl"
    @load-error="handleLoadError"
    @bridge-message="handleBridgeMessage"
    @console-log="handleConsoleLog"
  />
</template>

<script>
import {
  injectBridgeIITC,
  writeBridgeScriptFile,
  injectPrimeParams,
  writePrimeParamsFile,
  router,
} from '@/utils/bridge';
import { injectCustomStyles, writeCustomStylesFile } from '~/utils/iitc-prime-resources';
import { injectDebugBridge, writeDebugBridgeFile } from '@/utils/bridge/debug-bridge';
import { injectDemoMode, writeDemoModeFile } from '@/utils/bridge/demo-mode';
import {
  deletePluginScriptFile,
  readPluginScriptCode,
  pluginScriptName,
  PLUGINS_INJECTED_MAP,
} from '@/utils/manager/plugin-scripts';
import {
  batchInjectPluginScripts,
  createColdStartCoordinator,
} from '@/utils/manager/plugin-injection';
import BaseWebView from './BaseWebView.vue';
import { addViewportParam, isIntelUrl, isDemoUrl, INGRESS_INTEL_MAP } from '@/utils/url-config';
import { isIOS, isAndroid, Utils } from '@nativescript/core';
import { webviewService } from '@/utils/webview/webview-service';
import { clearWebViewCache } from '@/utils/webview/cache';

import {
  changePortalHighlights,
  showLayer,
  switchToPane,
  closeDialog,
  setView,
  userLocationLocate,
  userLocationUpdate,
  userLocationOrientation,
  setSafeAreaInsets,
  applyPaneSafeAreaInsets,
  removePaneSafeAreaInsets,
} from '@/utils/bridge/events-to-iitc';

// Scripts pre-registered to run at DOMContentLoaded on every navigation (iOS: WKUserScript
// atDocumentEnd; Android: addDocumentStartJavaScript wrapped in a DOMContentLoaded guard).
// The `check` expression detects cold-start absence so the fallback `inject` can run.
const PRELOAD_SCRIPTS = [
  {
    name: 'iitcPrimeStyles',
    write: writeCustomStylesFile,
    inject: injectCustomStyles,
    check: 'document.getElementById("iitcprimecss") !== null',
  },
  {
    name: 'iitcBridge',
    write: writeBridgeScriptFile,
    inject: injectBridgeIITC,
    check: 'typeof window.app !== "undefined"',
  },
  {
    name: 'iitcDemoMode',
    write: writeDemoModeFile,
    inject: injectDemoMode,
    check: 'window.__iitcDemoModeRan === true',
  },
  {
    name: 'iitcDebugBridge',
    write: writeDebugBridgeFile,
    inject: injectDebugBridge,
    check: 'window.__debugBridgeInstalled === true',
  },
  {
    name: 'iitcPrimeParams',
    write: writePrimeParamsFile,
    inject: injectPrimeParams,
    check: 'typeof window.__iitcShowZoom !== "undefined"',
    // Re-registered on reload; re-registration moves a script to the end of the
    // WKUserScript list, so only this settings-dependent entry is dynamic.
    dynamic: true,
  },
];

export default {
  name: 'AppWebView',

  components: {
    BaseWebView,
  },

  emits: ['console-log', 'webview-loaded'],

  data() {
    return {
      store_unsubscribe: () => {},
      lastInjectedUrl: null, // URL (without hash) for which bridge was last injected
      pendingInjectionUrl: null, // URL set by onLoadStarted; onLoadFinished only injects for this URL
      injectionInProgress: false,
      scriptsReady: false, // Delays initial WebView navigation until preload + plugin scripts register
    };
  },

  computed: {
    intelMapUrl() {
      // Add viewport param to current URL
      const currentUrl = this.$store.state.ui.currentUrl;
      const finalUrl = addViewportParam(currentUrl, this.$store.getters['settings/isDesktopMode']);
      return finalUrl;
    },

    webviewSrc() {
      return this.scriptsReady ? this.intelMapUrl : '';
    },

    webview() {
      return this.$refs.baseWebView?.webview;
    },
  },

  methods: {
    handlePopupNavigate(url) {
      if (isIntelUrl(url)) {
        this.$store.dispatch('ui/reloadWebView', url);
      }
    },

    handleExternalUrl(url) {
      if (url) Utils.openUrl(url);
    },

    handleLoadError(error) {
      console.error('WebView load error:', error);
    },

    async onLoadStarted(arg) {
      // onLoadStarted fires only for top-level page navigation,
      // not for subresources - use it to mark which URL needs bridge injection.
      // Ignore internal navigations (about:blank, file://) - they don't require webview reset
      if (!arg?.url || arg.url === 'about:blank' || arg.url.startsWith('file://')) {
        return;
      }

      const urlWithoutHash = arg.url.split('#')[0];

      // iOS fires loadStarted for same-document hash navigation but never fires loadFinished.
      // Only skip if the URL actually contains a hash - a plain URL reload must proceed normally.
      if (arg.url.includes('#') && urlWithoutHash === this.lastInjectedUrl) {
        return;
      }

      try {
        if (isIntelUrl(arg.url)) {
          // Leaving the demo server (logout redirects to real intel) turns demo mode off
          if (!isDemoUrl(arg.url) && isDemoUrl(this.$store.state.ui.currentUrl)) {
            await this.$store.dispatch('ui/setCurrentUrl', INGRESS_INTEL_MAP);
          }

          // Mark this URL as pending injection; onLoadFinished will inject only for this URL
          this.pendingInjectionUrl = urlWithoutHash;
          this.lastInjectedUrl = null;
          await this.$store.dispatch('navigation/resetPanes');
          await this.$store.dispatch('navigation/resetDialogs');
          await this.$store.dispatch('map/resetInternalHostnames');
        }

        await this.$store.dispatch('ui/setWebviewLoaded', false);
      } catch (error) {
        console.error('[AppWebView] onLoadStarted error:', error.message, error.stack);
      }
    },

    async onLoadFinished(arg) {
      // Only process Intel pages
      if (!isIntelUrl(arg?.url)) {
        return;
      }

      const urlWithoutHash = arg.url.split('#')[0];

      // Skip subresources (/r/*, *.js, etc.) and hash-only changes:
      // only inject for the exact URL that triggered onLoadStarted
      if (urlWithoutHash !== this.pendingInjectionUrl) {
        return;
      }

      // Prevent concurrent injections
      if (this.injectionInProgress) {
        return;
      }

      // Lock injection BEFORE any async operations
      this.injectionInProgress = true;

      try {
        for (const script of PRELOAD_SCRIPTS) {
          const present = await this.webview.executeJavaScript(script.check);
          if (present !== true) {
            await script.inject(this.webview);
          }
        }

        // Inject only plugins a pre-registered script didn't run; the per-file
        // guard no-ops a redundant inject when injection timing races the load.
        await this.injectEnabledPlugins();

        this.lastInjectedUrl = urlWithoutHash;
        this.pendingInjectionUrl = null;

        await this.$store.dispatch('ui/setWebviewLoaded', true);
      } catch (error) {
        console.error('[AppWebView] Bridge injection failed:', error);
      } finally {
        this.injectionInProgress = false;
      }
    },

    async onWebViewLoaded({ webview }) {
      webviewService.register(js => webview.executeJavaScript(js));

      if (isIOS) {
        // Prevent iOS from auto-shifting web content into safe area.
        // 2 = UIScrollViewContentInsetAdjustmentBehavior.never
        const nativeView = webview?.nativeViewProtected;
        if (nativeView?.scrollView) {
          nativeView.scrollView.contentInsetAdjustmentBehavior = 2;
        }
      }

      try {
        this.coldStartWebview = webview;
        await this.coldStartCoordinator.onWebViewLoaded();
      } catch (error) {
        console.error('[AppWebView] Cold-start script registration failed:', error);
      }

      this.$emit('webview-loaded', { webview });
    },

    registerPreloadScripts(webview, { dynamicOnly = false } = {}) {
      const promise = this._registerPreloadScripts(webview, { dynamicOnly });
      if (!dynamicOnly) {
        this.preloadRegistrationPromise = promise;
      }
      return promise;
    },

    async _registerPreloadScripts(webview, { dynamicOnly = false } = {}) {
      if (!webview) return;
      for (const script of PRELOAD_SCRIPTS) {
        if (dynamicOnly && !script.dynamic) continue;
        try {
          const filePath = await script.write();
          webview.removeAutoLoadJavaScriptFile(script.name);
          await webview.autoLoadJavaScriptFile(script.name, filePath);
        } catch (error) {
          console.error(`[AppWebView] Failed to register ${script.name}:`, error);
        }
      }
    },

    // Pre-register plugins as document-start scripts. On Android this requires
    // addDocumentStartJavaScript support; without it the x-local async fallback would arrive
    // after onLoadFinished and double-inject the non-idempotent IITC core.
    registerPluginScripts() {
      const webview = this.webview;
      if (!webview) return;
      if (!isIOS) {
        if (!isAndroid) return;
        try {
          if (
            !androidx.webkit.WebViewFeature.isFeatureSupported(
              androidx.webkit.WebViewFeature.DOCUMENT_START_SCRIPT
            )
          )
            return;
        } catch {
          return;
        }
      }

      // manager/run and handlePluginEvent can overlap; coalesce into one run.
      if (this.pluginRegistrationPromise) {
        this.pluginRegistrationPending = true;
        return this.pluginRegistrationPromise;
      }
      this.pluginRegistrationPromise = this._runPluginRegistration().finally(() => {
        this.pluginRegistrationPromise = null;
      });
      return this.pluginRegistrationPromise;
    },

    async _runPluginRegistration() {
      if (this.preloadRegistrationPromise) {
        await this.preloadRegistrationPromise.catch(() => {});
      }
      do {
        this.pluginRegistrationPending = false;
        await this._registerPluginScriptsOnce();
      } while (this.pluginRegistrationPending);
    },

    async _registerPluginScriptsOnce() {
      const webview = this.webview;
      if (!webview) return;

      try {
        const scripts = await this.$store.dispatch('manager/getEnabledPluginScripts');
        const newUids = scripts.map(s => s.uid);
        const newUidSet = new Set(newUids);

        for (const uid of this.registeredPluginUids) {
          if (!newUidSet.has(uid)) {
            webview.removeAutoLoadJavaScriptFile(pluginScriptName(uid));
            await deletePluginScriptFile(uid);
          }
        }

        for (const { uid, filePath } of scripts) {
          webview.removeAutoLoadJavaScriptFile(pluginScriptName(uid));
          await webview.autoLoadJavaScriptFile(pluginScriptName(uid), filePath);
        }

        this.registeredPluginUids = newUids;
      } catch (error) {
        console.error('[AppWebView] Failed to register plugin scripts:', error);
      }
    },

    handleBridgeMessage(eventData) {
      router(eventData).catch(error => {
        console.error('[AppWebView] Bridge router error:', error.message, error.stack);
      });
    },

    handleConsoleLog(logData) {
      this.$emit('console-log', logData);
    },

    executeDebugCommand(command) {
      if (!this.$refs.baseWebView || !command) return;
      this.$refs.baseWebView.executeCommand(command);
    },

    async injectEnabledPlugins() {
      // uids already run on this load.
      const injectedJson = await this.webview.executeJavaScript(
        `JSON.stringify(Object.keys(window.${PLUGINS_INJECTED_MAP}||{}))`
      );
      const injected = new Set(JSON.parse(injectedJson || '[]'));

      // Fast path: all pre-registered plugins already ran -> skip the worker call.
      // registeredPluginUids is empty before pre-registration, so fall through.
      if (
        this.registeredPluginUids.length &&
        this.registeredPluginUids.every(uid => injected.has(uid))
      ) {
        return;
      }

      const scripts = await this.$store.dispatch('manager/getEnabledPluginScripts');
      const missingScripts = scripts.filter(script => !injected.has(script.uid));
      try {
        await batchInjectPluginScripts(this.webview, missingScripts, readPluginScriptCode);
      } catch (error) {
        console.error('[AppWebView] Batched plugin injection failed:', error);
      }
    },

    async injectPlugin(plugin) {
      if (!this.webview || !plugin?.filePath) return;
      try {
        const code = await readPluginScriptCode(plugin.filePath);
        await this.webview.executeJavaScript(code, false);
      } catch (error) {
        console.error(`[AppWebView] Plugin ${plugin.uid} injection failed:`, error);
      }
    },

    async performReload() {
      const webview = this.webview;
      if (!webview) return;
      if (this.pluginRegistrationPromise) await this.pluginRegistrationPromise;
      // Only re-register the dynamic script: static ones stay ordered before plugins.
      await this.registerPreloadScripts(webview, { dynamicOnly: true });
      this.lastInjectedUrl = null; // reload keeps IITC's hash; don't let the fragment guard skip it
      this.$refs.baseWebView.reload();
    },
  },

  created() {
    // Non-reactive: avoid Vue observing large plugin code strings.
    this.registeredPluginUids = [];
    this.preloadRegistrationPromise = null;
    this.pluginRegistrationPromise = null;
    this.pluginRegistrationPending = false;
    this.coldStartWebview = null;
    this.reloadPending = false;
    this.coldStartCoordinator = createColdStartCoordinator({
      isManagerInitialized: () => this.$store.state.manager.isInitialized,
      registerPreloadScripts: () =>
        this.registerPreloadScripts(this.coldStartWebview ?? this.webview),
      registerPluginScripts: () => this.registerPluginScripts(),
      onReady: () => {
        this.scriptsReady = true;
      },
    });

    this.mainPageActive_unwatch = this.$watch(
      () => this.$store.state.ui.isMainPageFocused,
      active => {
        if (active && this.reloadPending) {
          this.reloadPending = false;
          this.performReload().catch(error => {
            console.error('[AppWebView] Deferred reload failed:', error);
          });
        }
      }
    );

    this.store_unsubscribe = this.$store.subscribeAction({
      error: async (action, _state, error) => {
        if (action.type !== 'manager/run') return;
        console.error('[AppWebView] manager/run failed, unblocking WebView load:', error);
        await this.coldStartCoordinator.onManagerRunError();
      },
      after: async (action, state) => {
        const webview = this.webview;
        // Gone with a destroyed Android activity, while GPS updates keep coming;
        // onWebViewLoaded registers the scripts again once it is recreated
        if (!webview?.nativeViewProtected) return;

        try {
          switch (action.type) {
            case 'manager/run':
              await this.coldStartCoordinator.onManagerRunAfter();
              break;
            case 'manager/handlePluginEvent':
              await this.registerPluginScripts();
              break;
            case 'ui/reloadWebView':
              if (action.payload) {
                this.lastInjectedUrl = null; // OAuth URL has a hash; don't let the fragment guard skip it
                this.$refs.baseWebView.reload(
                  addViewportParam(action.payload, this.$store.getters['settings/isDesktopMode'])
                );
              } else if (this.$store.state.ui.isMainPageFocused) {
                await this.performReload();
              } else {
                this.reloadPending = true;
              }
              break;
            case 'ui/reloadIITC':
              if (action.payload) await clearWebViewCache(webview);
              await this.$store.dispatch('ui/reloadWebView');
              break;
            case 'ui/iitcBootFinished': {
              // Re-inject after IITC boot since document.head was replaced
              await injectCustomStyles(webview);
              // Set initial safe area insets after IITC loads
              const wsa = this.$store.getters['ui/webviewSafeArea'];
              await webview.executeJavaScript(
                setSafeAreaInsets(wsa.top, wsa.bottom, wsa.left, wsa.right)
              );
              break;
            }
            case 'map/setInjectPlugin':
              await this.injectPlugin(action.payload);
              break;
            case 'map/executeJavaScript':
              if (webview && action.payload) {
                await webview.executeJavaScript(action.payload);
              }
              break;
            case 'map/setActiveBaseLayer':
              await webview.executeJavaScript(showLayer(action.payload, true));
              break;
            case 'map/setOverlayLayerProperty': {
              const overlay_layer = state.map.overlayLayers[action.payload.index];
              await webview.executeJavaScript(
                showLayer(overlay_layer.layerId, overlay_layer.active)
              );
              break;
            }
            case 'map/setActiveHighlighter':
              await webview.executeJavaScript(changePortalHighlights(action.payload));
              break;
            case 'navigation/setCurrentPane': {
              await webview.executeJavaScript(switchToPane(action.payload));
              if (action.payload === 'map') {
                await webview.executeJavaScript(removePaneSafeAreaInsets());
              } else {
                await webview.executeJavaScript(applyPaneSafeAreaInsets());
              }
              break;
            }
            case 'navigation/closeDialog':
              await webview.executeJavaScript(closeDialog(action.payload));
              break;
            case 'map/locateMapOnce':
              await webview.executeJavaScript(
                setView(action.payload.lat, action.payload.lng, action.payload.persistentZoom)
              );
              break;
            case 'map/userLocationLocate': {
              const { lat, lng, accuracy, persistentZoom } = action.payload;
              await webview.executeJavaScript(
                userLocationLocate(lat, lng, accuracy, persistentZoom)
              );
              break;
            }
            case 'map/setLocation':
              await webview.executeJavaScript(
                userLocationUpdate(action.payload.lat, action.payload.lng)
              );
              break;
            case 'map/userLocationOrientation':
              await webview.executeJavaScript(userLocationOrientation(action.payload.direction));
              break;
            case 'ui/setKeyboardOpen':
            case 'ui/setScreenSafeArea':
            case 'ui/setLayoutDimensions':
            case 'ui/setPanelPosition': {
              const wsa = this.$store.getters['ui/webviewSafeArea'];
              await webview.executeJavaScript(
                setSafeAreaInsets(wsa.top, wsa.bottom, wsa.left, wsa.right)
              );
              break;
            }
          }
        } catch (error) {
          // WKWebView rejects with an NSError, e.g. when its content process dies; nothing to report
          if (!(isIOS && error instanceof NSError)) throw error;
          console.error(`[AppWebView] ${action.type} failed:`, error);
        }
      },
    });
  },

  beforeUnmount() {
    this.store_unsubscribe();
    this.mainPageActive_unwatch?.();
    webviewService.unregister();
  },
};
</script>
