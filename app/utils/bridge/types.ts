// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

import type { MapStatus, PortalStatus } from '@/store/modules/map';

/** Calls the page makes through `window.app`, with their arguments by name */
export interface BridgeEvents {
  intentPosLink: {
    lat: number;
    lng: number;
    zoom: number;
    title: string;
    isPortal: boolean;
    guid?: string;
  };
  switchToPane: { id: string };
  /** `open` is false once the dialog is closed */
  dialogOpened: { id: string; open: boolean };
  dialogFocused: { id: string };
  bootFinished: Record<never, never>;
  /** Both are JSON arrays of layers */
  setLayers: { base_layer: string; overlay_layer: string };
  addPortalHighlighter: { name: string };
  setActiveHighlighter: { name: string };
  addPane: { name: string; label: string; icon?: string };
  setPortalStatus: Omit<PortalStatus, 'isNeutral'>;
  setMapStatus: MapStatus;
  /** From 0 to 1, or -1 while the progress is unknown */
  setProgress: { progress: number };
  addInternalHostname: { domain: string };
  setFollowMode: { follow: boolean };
  setMapDarkMode: { isDark: boolean };
  saveFile: { filename: string; dataType: string; content: string };
  copy: { s: string };
  shareString: { str: string };
  openDemo: Record<never, never>;
  reloadIITC: { clearCache?: boolean };
  setPermalink: { href: string };
}

type Events = BridgeEvents & {
  /** JSON of a GmRequest */
  gmBridgeRequest: string;
  'console:log': unknown;
};

export type BridgeEvent = { [Name in keyof Events]: [Name, Events[Name]] }[keyof Events];

/** Requests from the GM functions of plugins, built by lib-iitc-manager */
export type GmRequest =
  | { task_type: 'getStorage'; task_uuid: string }
  | { task_type: 'setValue'; key: string; value?: string }
  | { task_type: 'delValue'; key: string }
  | {
      task_type: 'xmlHttpRequest';
      task_uuid: string;
      url: string | null;
      method?: string | null;
      headers?: Record<string, string>;
      data?: string | null;
      timeout?: number;
    };
