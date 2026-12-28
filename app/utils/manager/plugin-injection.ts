// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

// Ordering rules for userscripts run in the IITC page: the run-once guard written
// around each script and the order of document-start registrations.

import type { EnabledPluginScript, RegisteredPluginScript } from './types';

// Per-document map of uids already run; AppWebView reads it to skip re-injecting.
export const PLUGINS_INJECTED_MAP = '__iitcInjected';

// The first injection path to run a script claims its uid, so a timing race can't run
// it twice. A script wrapped with GM bindings calls window.__iitc_gm__ before its body;
// without the GM API it stays unclaimed, and the load-finished fallback runs it later.
// Block-wrapping is safe - injected code is always an IIFE/expression.
export function wrapWithInjectedGuard(
  uid: string,
  code: string,
  { needsGmApi }: { needsGmApi: boolean }
): string {
  const key = JSON.stringify(uid);
  const map = `window.${PLUGINS_INJECTED_MAP}`;
  const gmReady = needsGmApi ? "&&typeof window.__iitc_gm__==='function'" : '';
  return `${map}=${map}||{};if(!${map}[${key}]${gmReady}){${map}[${key}]=true;\n${code}\n}`;
}

// FNV-1a over UTF-16 code units: tells a changed script from an unchanged one.
export function scriptHash(code: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < code.length; i++) {
    hash ^= code.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${code.length}:${(hash >>> 0).toString(36)}`;
}

// Document-start scripts run in registration order, and re-adding one moves it to
// the end. Keeps the leading run of unchanged scripts; everything from the first
// difference is removed from the last one back, then added again in order. A page
// that loads mid-way gets a prefix of the list, never the GM API after the scripts
// that call it.
export function planPluginRegistration(
  registered: RegisteredPluginScript[],
  next: EnabledPluginScript[]
): { remove: string[]; add: EnabledPluginScript[] } {
  let kept = 0;
  while (
    kept < registered.length &&
    kept < next.length &&
    registered[kept].uid === next[kept].uid &&
    registered[kept].hash === next[kept].hash
  ) {
    kept++;
  }
  return {
    remove: registered
      .slice(kept)
      .map(script => script.uid)
      .reverse(),
    add: next.slice(kept),
  };
}
