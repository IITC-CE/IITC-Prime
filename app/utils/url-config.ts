// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

export const INGRESS_INTEL_MAP = 'https://intel.ingress.com/intel';

// Public demo server serving sample data without an Ingress sign-in.
export const DEMO_INTEL_HOST = 'demo.iitc.app';
export const DEMO_INTEL_MAP = `https://${DEMO_INTEL_HOST}/intel`;

export const INITIAL_INTERNAL_HOSTNAMES = [
  'intel.ingress.com',
  'login.ingress.com',
  'signin.nianticlabs.com',
  'signin.nianticspatial.com',
  DEMO_INTEL_HOST,
];

const INTEL_HOSTS = new Set(['intel.ingress.com', DEMO_INTEL_HOST]);

// Hosts a Google or Apple sign-in flow passes through; Google may use a country domain
const LOGIN_HOST_PATTERNS = [
  /^(accounts|myaccount|appengine|gds)\.google\.(com|[a-z]{2}|com?\.[a-z]{2})$/,
  /^accounts\.youtube\.com$/,
  /^appleid\.apple\.com$/,
];

// Schemes a WebView renders itself; anything else is an app/deep link
// (tg:, mailto:, geo:, ...) that must be handed to the OS instead of loaded.
const WEBVIEW_SCHEMES = new Set([
  'http',
  'https',
  'about',
  'file',
  'data',
  'blob',
  'javascript',
  'x-local',
]);

const hostnameOf = (url: string | undefined) => {
  try {
    return new URL(url).hostname;
  } catch {
    return '';
  }
};

/**
 * True if the URL points at the Intel map host
 */
export const isIntelUrl = (url: string | undefined): boolean => INTEL_HOSTS.has(hostnameOf(url));

/**
 * True if the URL points at the public demo server host
 */
export const isDemoUrl = (url: string): boolean => hostnameOf(url) === DEMO_INTEL_HOST;

/**
 * True if the URL points at a sign-in provider page
 */
export const isLoginUrl = (url: string): boolean => {
  const hostname = hostnameOf(url);
  return LOGIN_HOST_PATTERNS.some(pattern => pattern.test(hostname));
};

/**
 * True if the URL host is one of the hostnames or their subdomain
 */
export const isUrlOnHostnames = (url: string, hostnames: string[]): boolean => {
  const hostname = hostnameOf(url);
  return hostnames.some(domain => hostname === domain || hostname.endsWith('.' + domain));
};

/**
 * True for URLs whose scheme points at an external app (deep link) rather than web
 * content the WebView can display.
 */
export const isExternalAppSchemeUrl = (url: string): boolean => {
  if (!url) return false;
  const match = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(url);
  if (!match) return false;
  return !WEBVIEW_SCHEMES.has(match[1].toLowerCase());
};

export type PopupUrlTarget = 'main' | 'popup' | 'external';

/**
 * Where a URL opened from or inside a popup belongs
 */
export const popupUrlTarget = (url: string, internalHostnames: string[]): PopupUrlTarget => {
  if (isIntelUrl(url)) return 'main';
  if (isExternalAppSchemeUrl(url)) return 'external';
  // about:blank, data:, blob:, file:// are the popup's own content
  if (!/^https?:/i.test(url)) return 'popup';
  if (isUrlOnHostnames(url, internalHostnames) || isLoginUrl(url)) return 'popup';
  return 'external';
};

/**
 * True if the main WebView may load the URL; others open in the system browser
 */
export const isMainWebViewUrlAllowed = (url: string, internalHostnames: string[]): boolean => {
  if (!internalHostnames.length) return true;

  // Allow internal/system URLs
  if (url === 'about:blank' || url?.startsWith('file://')) return true;

  // The Intel sign-in page redirects the main frame to the provider
  return isUrlOnHostnames(url, internalHostnames) || isLoginUrl(url);
};

/**
 * True if the URL points to a userscript plugin: a remote .user.js or a local file
 */
export const isPluginUrl = (url: string | null | undefined): boolean => {
  if (!url || typeof url !== 'string') return false;
  if (/^https?:\/\/.+\.user\.js(\?.*)?$/i.test(url)) return true;
  return url.startsWith('content://') || url.startsWith('file://');
};

/**
 * Convert a deep link to the Intel map URL
 * @param url - iitc:// link or an intel.ingress.com URL
 * @returns Intel map URL, or null if the link is not for Intel or unparseable
 */
export const deepLinkToIntelUrl = (url: string | null | undefined): string | null => {
  if (!url || typeof url !== 'string') return null;

  try {
    // Only the query is used, so iitc://intel?pll=… and iitc://intel.ingress.com/?pll=… both work
    if (url.startsWith('iitc://')) {
      return new URL(INGRESS_INTEL_MAP + new URL(url).search).toString();
    }

    if (url.includes('://intel.ingress.com')) {
      return new URL(url).toString();
    }
  } catch {
    return null;
  }

  return null;
};

/**
 * Add viewport parameter to URL for desktop/mobile mode switching
 * vp=f enables desktop mode, vp=m is the default mobile view
 * @param url - The base URL
 * @returns URL with the viewport parameter
 */
export const addViewportParam = (url: string, desktopMode: boolean): string => {
  if (!url) return url;

  const parsed = new URL(url);
  parsed.searchParams.set('vp', desktopMode ? 'f' : 'm');
  return parsed.toString();
};
