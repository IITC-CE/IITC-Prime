// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

import store from '@/store';
import { ApplicationSettings } from '@nativescript/core';
import { strToBase64 } from 'lib-iitc-manager';
import { showLocationShareOptions } from '@/utils/share';
import { shareFile } from '@/utils/file-manager';
import { copyToClipboard } from '@/utils/clipboard';
import { shareContent } from '~/utils/platform/system';
import { mapIcon } from '@/utils/pane-icon-compat';
import { alert } from '@/utils/dialogs';
import { l } from '@nativescript-community/l';
import type { Layer, MapStatus, PortalStatus } from '@/store/modules/map';
import type { GmRequest } from './types';

/**
 * Handles request to share geographic position
 * @param lat - Latitude
 * @param lng - Longitude
 * @param zoom - Map zoom level
 * @param title - Location title
 * @param isPortal - Whether this is a portal location
 * @param guid - Portal's globally unique identifier
 * @returns Success status
 */
export const sharePosition = (
  lat: number,
  lng: number,
  zoom: number,
  title: string,
  isPortal: boolean,
  guid: string | null
): Promise<boolean> => {
  return showLocationShareOptions(lat, lng, title, isPortal, guid);
};

/**
 * Returns the versionName of mobile app
 */
export const getVersionName = (): string => {
  const appVersionName = require('@nativescript/appversion');
  return appVersionName.getVersionNameSync();
};

/**
 * Returns whether zoom control buttons should be shown
 */
export const getZoomControl = (): boolean => {
  return store.getters['settings/isZoomControl'];
};

/**
 * Fires when IITC completes its initialization process
 */
export const bootFinished = async (): Promise<void> => {
  await store.dispatch('ui/iitcBootFinished');

  if (await store.dispatch('ui/consumeDemoWelcome')) {
    await alert({
      title: l('demo.welcome.title'),
      message: l('demo.welcome.message'),
    });
  }
};

/**
 * Switching the active panel, if required.
 * @param name Panel ID
 */
export const switchToPane = async (name: string): Promise<void> => {
  if (store.state.navigation.currentPane !== name) {
    store.commit('navigation/SET_CURRENT_PANE', name);
  }
};

/**
 * Tracks jQuery UI dialog open/close for the Android back button.
 * @param id Dialog ID (key in window.DIALOGS)
 * @param open `false` when the dialog was closed
 */
export const dialogOpened = async (id: string, open: boolean): Promise<void> => {
  await store.dispatch(open ? 'navigation/dialogOpened' : 'navigation/dialogClosed', id);
};

/**
 * Moves the focused dialog to the top of the back stack.
 * @param id Dialog ID (key in window.DIALOGS)
 */
export const dialogFocused = async (id: string): Promise<void> => {
  await store.dispatch('navigation/dialogFocused', id);
};

/**
 * Assigns the basemap and overlay layers.
 * @param base_layers List of objects of map providers
 * @param overlay_layer List of objects of overlay layers
 */
export const setLayers = async (base_layers: Layer[], overlay_layer: Layer[]): Promise<void> => {
  await store.dispatch('map/setBaseLayers', base_layers);
  await store.dispatch('map/setOverlayLayers', overlay_layer);
};

/**
 * Adds a new portal highlighter to the available list
 * @param name Highlighter name
 */
export const addPortalHighlighter = async (name: string): Promise<void> => {
  await store.dispatch('map/addHighlighter', name);
};

/**
 * Sets the active portal highlighter
 * @param name Highlighter name
 */
export const setActiveHighlighter = async (name: string): Promise<void> => {
  if (store.state.map.highlighterSelected !== name) {
    await store.dispatch('map/setActiveHighlighter', name);
  }
};

/**
 * Adding IITC panels. Panels allow to display some windows in full screen in mobile IITC.
 * @param name Panel ID
 * @param label Display name
 * @param icon Icon name
 */
export const addPane = async (name: string, label: string, icon?: string): Promise<void> => {
  if (!store.state.navigation.panes.find(o => o.name === name)) {
    await store.dispatch('navigation/addPane', {
      name: name,
      label: label,
      icon: mapIcon(icon),
    });
  }
};

/**
 * Handles portal status data from IITC
 * @param guid - Portal's globally unique identifier
 * @param team - Portal's team (faction)
 * @param level - Portal's level
 * @param title - Portal's name/title
 * @param health - Portal's health percentage
 * @param resonators - Portal's resonators data
 * @param levelColor - Portal's level color
 * @param isLoading - Boolean indicating if portal details are still loading
 */
export const setPortalStatus = async (
  guid: PortalStatus['guid'],
  team: PortalStatus['team'],
  level: PortalStatus['level'],
  title: PortalStatus['title'],
  health: PortalStatus['health'],
  resonators: PortalStatus['resonators'],
  levelColor: PortalStatus['levelColor'],
  isLoading: boolean
): Promise<void> => {
  const data = {
    guid,
    team,
    level,
    isNeutral: team === 'N' || team === 'NEUTRAL',
    title,
    health,
    resonators,
    levelColor,
    isLoading,
  };
  await store.dispatch('map/setPortalStatus', data);
};

/**
 * Handles map status data from IITC
 * @param portalLevels - Information about visible portal levels and link lengths
 * @param mapStatus - Current map loading status and progress
 * @param requests - Active and failed request counts
 */
export const setMapStatus = async (
  portalLevels: MapStatus['portalLevels'],
  mapStatus: MapStatus['mapStatus'],
  requests: MapStatus['requests']
): Promise<void> => {
  const data = {
    portalLevels,
    mapStatus,
    requests,
  };
  await store.dispatch('map/setMapStatus', data);
};

/**
 * Sets the progress of loading page resources.
 * @param progress Number from 0 to 1. If there is request, but it is impossible to determine progress, then -1.
 */
export const setProgress = async (progress: number): Promise<void> => {
  if (progress !== -1) {
    // maximum for setProgress is 100
    await store.dispatch('ui/setProgress', Math.round(progress * 100));
  } else {
    await store.dispatch('ui/setProgress', 0);
  }
};

/**
 * Adds a new domain to the allowed domains list
 * @param domain Domain name to add
 */
export const addInternalHostname = async (domain: string): Promise<void> => {
  await store.dispatch('map/addInternalHostname', domain);
};

/**
 * Opens the public demo server, invoked by the in-page "Try demo" button
 */
export const openDemo = async (): Promise<void> => {
  await store.dispatch('ui/enableDemoMode');
};

/**
 * Reloads IITC, e.g. from the "IITC is out of date" dialog
 * @param clearCache Clear the WebView HTTP cache before reloading
 */
export const reloadIITC = async (clearCache?: boolean): Promise<void> => {
  await store.dispatch('ui/reloadIITC', clearCache === true);
};

/**
 * Handles follow mode state changes from IITC user location plugin
 * @param follow - Whether follow mode is active
 */
export const setFollowMode = async (follow: boolean): Promise<void> => {
  await store.dispatch('map/setFollowingUser', follow);
};

/**
 * Handles base map theme changes from IITC
 * @param isDark - Whether the active base map is dark-themed
 */
export const setMapDarkMode = async (isDark: boolean): Promise<void> => {
  await store.dispatch('ui/setMapDarkMode', isDark);
};

export type SaveFileResult = { success: true } | { success: false; error: string };

/**
 * Handles file save requests from IITC
 * @param filename - Name of the file to save
 * @param dataType - MIME type of the file, not used
 * @param content - File content (text only)
 * @returns Result object with success status
 */
export const saveFile = async (
  filename: string,
  dataType: string,
  content: string
): Promise<SaveFileResult> => {
  try {
    await shareFile(filename, content);
    return { success: true };
  } catch (error) {
    console.error('Bridge saveFile error:', error);
    return { success: false, error: error.message };
  }
};

/**
 * Handles copy to clipboard requests from IITC
 * @param text - Text to copy to clipboard
 */
export const copyToClipboardBridge = async (text: string): Promise<void> => {
  await copyToClipboard(text, 'Copied to clipboard');
};

/**
 * Handles share string requests from IITC
 * @param text - Text to share
 */
export const shareString = async (text: string): Promise<void> => {
  try {
    const success = shareContent(text, 'text');
    if (!success) {
      // Fallback to clipboard if sharing fails
      await copyToClipboard(text, 'Shared to clipboard (sharing unavailable)');
    }
  } catch (error) {
    console.error('Bridge shareString error:', error);
    // Fallback to clipboard if sharing fails
    await copyToClipboard(text, 'Shared to clipboard (sharing unavailable)');
  }
};

/**
 * Handles GM API bridge requests from WebView plugins.
 * @param dataStr - JSON-encoded request data
 */
export const gmBridgeRequest = async (dataStr: string): Promise<void> => {
  const data: GmRequest = JSON.parse(dataStr);

  switch (data.task_type) {
    case 'getStorage': {
      const allKeys = ApplicationSettings.getAllKeys();
      const pluginData: Record<string, string> = {};
      for (const key of allKeys) {
        if (key.startsWith('VMin')) {
          pluginData[key] = ApplicationSettings.getString(key);
        }
      }
      const response = strToBase64(
        JSON.stringify({
          task_type: 'getStorage',
          response: JSON.stringify(pluginData),
        })
      );
      await store.dispatch(
        'map/executeJavaScript',
        `window.dispatchEvent(new CustomEvent('gmBridgeResponse', { detail: '${response}' }))`
      );
      break;
    }
    case 'setValue':
      ApplicationSettings.setString(data.key, data.value);
      break;
    case 'delValue':
      ApplicationSettings.remove(data.key);
      break;
    case 'xmlHttpRequest': {
      try {
        const options: RequestInit = {
          method: data.method || 'GET',
          headers: data.headers || {},
        };
        if (data.data) {
          options.body = data.data;
        }
        if (data.timeout && data.timeout > 0) {
          options.signal = AbortSignal.timeout(data.timeout);
        }

        const fetchResponse = await fetch(data.url, options);
        const responseText = await fetchResponse.text();

        const responseHeaders: Record<string, string> = {};
        fetchResponse.headers.forEach((value, key) => {
          responseHeaders[key] = value;
        });

        const xhrResponse = {
          finalUrl: fetchResponse.url,
          readyState: 4,
          status: fetchResponse.status,
          statusText: fetchResponse.statusText,
          responseHeaders: Object.entries(responseHeaders)
            .map(([k, v]) => `${k}: ${v}`)
            .join('\r\n'),
          responseText: responseText,
          response: responseText,
        };

        const response = strToBase64(
          JSON.stringify({
            task_type: 'xmlHttpRequest',
            task_uuid: data.task_uuid,
            response: JSON.stringify(xhrResponse),
          })
        );
        await store.dispatch(
          'map/executeJavaScript',
          `window.dispatchEvent(new CustomEvent('gmBridgeResponse', { detail: '${response}' }))`
        );
      } catch (error) {
        console.error('[GM API] xmlHttpRequest error:', error);
      }
      break;
    }
    default:
      console.warn('[GM API] Unknown task_type:', (data as GmRequest).task_type);
  }
};
