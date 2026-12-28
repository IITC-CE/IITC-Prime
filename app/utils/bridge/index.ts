// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

import {
  sharePosition,
  switchToPane,
  dialogOpened,
  dialogFocused,
  bootFinished,
  getVersionName,
  getZoomControl,
  setLayers,
  addPane,
  setPortalStatus,
  setMapStatus,
  setProgress,
  addPortalHighlighter,
  setActiveHighlighter,
  addInternalHostname,
  setFollowMode,
  setMapDarkMode,
  saveFile,
  copyToClipboardBridge,
  shareString,
  gmBridgeRequest,
  openDemo,
  reloadIITC,
  type SaveFileResult,
} from './events-from-iitc';
import { File, isAndroid, knownFolders, path } from '@nativescript/core';
import type { AWebView } from '@nativescript-community/ui-webview';
import type { BridgeEvent, BridgeEvents } from './types';

export const router = async (event: BridgeEvent): Promise<SaveFileResult | void> => {
  const [eventName, eventData] = event;

  switch (eventName) {
    case 'intentPosLink':
      await sharePosition(
        eventData.lat,
        eventData.lng,
        eventData.zoom,
        eventData.title,
        eventData.isPortal,
        eventData.guid || null
      );
      break;
    case 'switchToPane':
      await switchToPane(eventData.id);
      break;
    case 'dialogOpened':
      await dialogOpened(eventData.id, eventData.open);
      break;
    case 'dialogFocused':
      await dialogFocused(eventData.id);
      break;
    case 'bootFinished':
      await bootFinished();
      break;
    case 'setLayers':
      await setLayers(JSON.parse(eventData.base_layer), JSON.parse(eventData.overlay_layer));
      break;
    case 'addPortalHighlighter':
      await addPortalHighlighter(eventData.name);
      break;
    case 'setActiveHighlighter':
      await setActiveHighlighter(eventData.name);
      break;
    case 'addPane':
      await addPane(eventData.name, eventData.label, eventData.icon);
      break;
    case 'setPortalStatus':
      await setPortalStatus(
        eventData.guid,
        eventData.team,
        eventData.level,
        eventData.title,
        eventData.health,
        eventData.resonators,
        eventData.levelColor,
        eventData.isLoading
      );
      break;
    case 'setMapStatus':
      await setMapStatus(eventData.portalLevels, eventData.mapStatus, eventData.requests);
      break;
    case 'setProgress':
      await setProgress(eventData.progress);
      break;
    case 'addInternalHostname':
      await addInternalHostname(eventData.domain);
      break;
    case 'setFollowMode':
      await setFollowMode(eventData.follow);
      break;
    case 'setMapDarkMode':
      await setMapDarkMode(eventData.isDark);
      break;
    case 'saveFile':
      return await saveFile(eventData.filename, eventData.dataType, eventData.content);
    case 'copy':
      await copyToClipboardBridge(eventData.s);
      break;
    case 'shareString':
      await shareString(eventData.str);
      break;
    case 'gmBridgeRequest':
      await gmBridgeRequest(eventData);
      break;
    case 'openDemo':
      await openDemo();
      break;
    case 'reloadIITC':
      await reloadIITC(eventData.clearCache);
      break;
    case 'setPermalink':
      // Intentionally ignored
      break;
    case 'console:log':
      // This event is handled by direct listeners in BaseWebView
      break;
    default:
      console.warn('[Bridge Router] Unknown event:', eventName, eventData);
  }
};

const buildBridgeScript = (): string => {
  let bridge = '';

  const events: { [Name in keyof BridgeEvents]?: (keyof BridgeEvents[Name])[] } = {
    intentPosLink: ['lat', 'lng', 'zoom', 'title', 'isPortal', 'guid'],
    shareString: ['str'],
    copy: ['s'],
    switchToPane: ['id'],
    bootFinished: [],
    setLayers: ['base_layer', 'overlay_layer'],
    addPortalHighlighter: ['name'],
    setActiveHighlighter: ['name'],
    addPane: ['name', 'label', 'icon'],
    setFollowMode: ['follow'],
    setMapDarkMode: ['isDark'],
    setPortalStatus: [
      'guid',
      'team',
      'level',
      'title',
      'health',
      'resonators',
      'levelColor',
      'isLoading',
    ],
    setMapStatus: ['portalLevels', 'mapStatus', 'requests'],
    setProgress: ['progress'],
    setPermalink: ['href'],
    addInternalHostname: ['domain'],
    saveFile: ['filename', 'dataType', 'content'],
    reloadIITC: ['clearCache'],
    openDemo: [],
    // Paused native JS injection while a <select> is open: on Android 4.x it closed the list.
    // spinnerEnabled: ['en'],
  };

  // Only the Android back button uses the dialog stack; without these IITC doesn't report dialogs
  if (isAndroid) {
    events.dialogFocused = ['id'];
    events.dialogOpened = ['id', 'open'];
  }

  // Classes on <html> that iitc-prime.css colours the page by
  const pageEffects: { [Name in keyof BridgeEvents]?: string } = {
    setMapDarkMode:
      'var c = document.documentElement.classList;' +
      " c.toggle('iitc-prime-map-dark', !!isDark);" +
      " c.toggle('iitc-prime-map-light', !isDark);",
    switchToPane: "document.documentElement.classList.toggle('iitc-prime-pane', id !== 'map');",
  };

  // regular sync bridge functions
  (Object.entries(events) as [keyof BridgeEvents, string[]][]).forEach(entry => {
    const [key, value] = entry;
    bridge +=
      'window.nsWebViewBridge.' +
      key +
      ' = function(' +
      value.join(', ') +
      ') {' +
      (pageEffects[key] ? ' ' + pageEffects[key] : '') +
      " return window.nsWebViewBridge.emit('JSBridge', ['" +
      key +
      "', {" +
      value.map(name => "'" + name + "': " + name).join(', ') +
      '}]); ' +
      '};\n';
  });
  bridge +=
    'window.nsWebViewBridge.getVersionName = function() {return window.__iitcVersionName;};\n';
  bridge +=
    'window.nsWebViewBridge.showZoom = function() {return window.__iitcShowZoom === true;};\n';

  // Set window.app at the END, after all functions are defined
  bridge += 'window.app = window.nsWebViewBridge;\n';

  return bridge;
};

const BRIDGE_SCRIPT_FILENAME = 'iitc-bridge.js';

/**
 * Write the bridge script to a file for registration via autoLoadJavaScriptFile
 * @returns Absolute path to the written file
 */
export const writeBridgeScriptFile = async (): Promise<string> => {
  const filePath = path.join(knownFolders.documents().path, BRIDGE_SCRIPT_FILENAME);
  await File.fromPath(filePath).writeText(buildBridgeScript());
  return filePath;
};

/**
 * Inject the bridge directly via executeJavaScript.
 * Fallback for when the pre-registered script is not yet available at load finish.
 */
export const injectBridgeIITC = async (webview: AWebView): Promise<void> => {
  await webview.executeJavaScript(buildBridgeScript());
};

const PRIME_PARAMS_FILENAME = 'prime-params.js';

// Native -> web parameters. Separate from the bridge so the bridge stays static.
// Add new parameters here; re-registration order is irrelevant for this script.
const buildPrimeParamsScript = () =>
  `window.__iitcVersionName = '${getVersionName()}';\n` +
  `window.__iitcShowZoom = ${getZoomControl()};`;

export const writePrimeParamsFile = async (): Promise<string> => {
  const filePath = path.join(knownFolders.documents().path, PRIME_PARAMS_FILENAME);
  await File.fromPath(filePath).writeText(buildPrimeParamsScript());
  return filePath;
};

export const injectPrimeParams = async (webview: AWebView): Promise<void> => {
  await webview.executeJavaScript(buildPrimeParamsScript());
};
