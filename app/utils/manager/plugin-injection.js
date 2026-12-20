// Copyright (C) 2026 IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

// The run-once guard written around each userscript run in the IITC page.

// Per-document map of uids already run; AppWebView reads it to skip re-injecting.
export const PLUGINS_INJECTED_MAP = '__iitcInjected';

// The first injection path to run a script claims its uid, so a timing race can't run
// it twice. A script wrapped with GM bindings calls window.__iitc_gm__ before its body;
// without the GM API it stays unclaimed, and the load-finished fallback runs it later.
// Block-wrapping is safe - injected code is always an IIFE/expression.
export function wrapWithInjectedGuard(uid, code, { needsGmApi }) {
  const key = JSON.stringify(uid);
  const map = `window.${PLUGINS_INJECTED_MAP}`;
  const gmReady = needsGmApi ? "&&typeof window.__iitc_gm__==='function'" : '';
  return `${map}=${map}||{};if(!${map}[${key}]${gmReady}){${map}[${key}]=true;\n${code}\n}`;
}
