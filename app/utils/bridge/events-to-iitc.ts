// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

/**
 * Shows or hides the basemap or overlay layer with id `id`.
 * @param id The layer ID
 * @param show Pass `false` to hide the layer
 */
export const showLayer = (id: number, show: boolean): string => {
  // One expression: the iOS WebView returns the value of the first statement, and the
  // Leaflet object returned here cannot be passed back
  return '(window.layerChooser.showLayer(' + id + ',' + show + '), true)';
};

/**
 * Changes active portal highlighter
 * @param name Highlighter name
 */
export const changePortalHighlights = (name: string): string => {
  return "window.changePortalHighlights('" + name + "'); true";
};

/**
 * Switching the active panel.
 * @param name Panel ID
 */
export const switchToPane = (name: string): string => {
  return "window.show?.('" + name + "'); true";
};

/**
 * Closes an IITC dialog and removes its element.
 * @param id Dialog ID (key in window.DIALOGS)
 */
export const closeDialog = (id: string): string => {
  // Plugin-supplied ids may contain quotes
  const key = JSON.stringify(id);
  return `(function() { var s = $(window.DIALOGS[${key}]); s.dialog('close'); s.remove(); })(); true`;
};

/**
 * Trigger locate action in `user-location` plugin
 * @param lat Latitude
 * @param lng Longitude
 * @param accuracy Accuracy in meters
 * @param persistentZoom Keep current zoom level
 */
export const userLocationLocate = (
  lat: number,
  lng: number,
  accuracy: number,
  persistentZoom: boolean
): string => {
  return `window.iitcLoaded && window.plugin?.userLocation?.locate(${lat}, ${lng}, ${accuracy}, ${persistentZoom}); true`;
};

/**
 * Update user location in `user-location` plugin
 * @param lat Latitude
 * @param lng Longitude
 */
export const userLocationUpdate = (lat: number, lng: number): string => {
  return `window.plugin?.userLocation?.onLocationChange(${lat}, ${lng}); true`;
};

/**
 * Update user orientation in `user-location` plugin
 * @param direction Direction in degrees (null to show circle)
 */
export const userLocationOrientation = (direction: number | null): string => {
  return `window.plugin?.userLocation?.onOrientationChange(${direction}); true`;
};

/**
 * Sets the view of the map
 * @param lat Latitude
 * @param lng Longitude
 * @param persistentZoom Keep current zoom level
 */
export const setView = (lat: number, lng: number, persistentZoom: boolean): string => {
  const zoom = persistentZoom ? 'window.map.getZoom()' : 'window.DEFAULT_ZOOM';
  return `(window.iitcLoaded && window.map.setView([${lat}, ${lng}], ${zoom}), true)`;
};

/**
 * Sets CSS safe area insets for all four sides.
 * Values are in DIPs, which are numerically equivalent to CSS px in a WebView.
 * @param top Top inset in DIPs
 * @param bottom Bottom inset in DIPs
 * @param left Left inset in DIPs
 * @param right Right inset in DIPs
 */
export const setSafeAreaInsets = (top = 0, bottom = 0, left = 0, right = 0): string => {
  return `
    document.documentElement.style.setProperty('--safe-area-inset-top', '${top}px');
    document.documentElement.style.setProperty('--safe-area-inset-bottom', '${bottom}px');
    document.documentElement.style.setProperty('--safe-area-inset-left', '${left}px');
    document.documentElement.style.setProperty('--safe-area-inset-right', '${right}px');
    true
  `;
};

// Skip elements that already manage their own top offset
export const applyPaneSafeAreaInsets = (): string => `
(function() {
  if (!window.__paneSafeAreaEls) window.__paneSafeAreaEls = [];
  document.querySelectorAll('body > div').forEach(function(el) {
    var cs = getComputedStyle(el);
    if (!el.classList.contains('safe-area-insets') &&
        cs.display !== 'none' &&
        parseFloat(cs.paddingTop) === 0 &&
        parseFloat(cs.marginTop) === 0) {
      el.classList.add('safe-area-insets');
      window.__paneSafeAreaEls.push(el);
    }
  });
})(); true`;

export const removePaneSafeAreaInsets = (): string => `
(function() {
  (window.__paneSafeAreaEls || []).forEach(function(el) {
    el.classList.remove('safe-area-insets');
  });
  window.__paneSafeAreaEls = [];
})(); true`;
