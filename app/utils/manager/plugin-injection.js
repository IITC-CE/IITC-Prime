// Copyright (C) 2026 IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

// Per-document map of uids already run; AppWebView reads it to skip re-injecting.
export const PLUGINS_INJECTED_MAP = '__iitcInjected';

// Idempotency guard so an injection-timing race can't run a userscript twice:
// the first injection path to run claims the uid, the other no-ops.
// On synchronous throw, delete the guard entry so fallback injection can retry.
export function wrapWithInjectedGuard(uid, code) {
  const key = JSON.stringify(uid);
  const map = `window.${PLUGINS_INJECTED_MAP}`;
  return (
    `${map}=${map}||{};if(!${map}[${key}]){try{${map}[${key}]=true;\n` +
    `${code}\n` +
    `}catch(__iitcErr){delete ${map}[${key}];throw __iitcErr;}}`
  );
}

// Read all missing plugin scripts from disk first and execute them in one
// synchronous JS evaluation so core's setTimeout(boot) on readyState === 'complete'
// cannot fire between core and subsequent plugins.
export async function batchInjectPluginScripts(webview, scripts, readCode) {
  if (!webview || !scripts?.length) return 0;

  const chunks = [];
  for (const script of scripts) {
    if (!script?.filePath) continue;
    try {
      const code = await readCode(script.filePath);
      if (code) chunks.push(code);
    } catch (error) {
      console.error(`[AppWebView] Failed to read plugin ${script.uid}:`, error);
    }
  }

  if (!chunks.length) return 0;
  await webview.executeJavaScript(chunks.join('\n;\n'), false);
  return chunks.length;
}

// Serializes preload registration before plugin registration and gates initial
// WebView navigation until scripts are ready (or manager initialization fails).
export function createColdStartCoordinator({
  isManagerInitialized,
  registerPreloadScripts,
  registerPluginScripts,
  onReady,
}) {
  let preloadPromise = null;
  let pluginPromise = null;
  let managerInitFailed = false;

  const ensurePluginsRegistered = () => {
    if (!pluginPromise) {
      pluginPromise = (async () => {
        if (preloadPromise) {
          await preloadPromise.catch(() => {});
        }
        await registerPluginScripts();
      })().finally(() => {
        pluginPromise = null;
      });
    }
    return pluginPromise;
  };

  return {
    async onWebViewLoaded() {
      try {
        preloadPromise = registerPreloadScripts();
        await preloadPromise;

        if (pluginPromise) {
          await pluginPromise;
        } else if (isManagerInitialized()) {
          await ensurePluginsRegistered();
        }
      } finally {
        if (isManagerInitialized() || managerInitFailed) {
          onReady();
        }
      }
    },

    async onManagerRunAfter() {
      try {
        await ensurePluginsRegistered();
      } finally {
        if (preloadPromise) {
          await preloadPromise.catch(() => {});
        }
        onReady();
      }
    },

    async onManagerRunError() {
      managerInitFailed = true;
      if (preloadPromise) {
        await preloadPromise.catch(() => {});
        onReady();
      }
    },
  };
}
