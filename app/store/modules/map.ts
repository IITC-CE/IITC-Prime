// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

import { INITIAL_INTERNAL_HOSTNAMES, isDemoUrl } from '@/utils/url-config';

import type { PluginScriptFile } from '@/utils/manager/types';
import type { StoreModule } from '../types';

/** In degrees, the accuracy in metres */
export interface UserPosition {
  lat: number;
  lng: number;
  accuracy: number;
}

/** A layer as IITC's layer chooser lists it */
export interface Layer {
  layerId: number;
  name: string;
  active: boolean;
}

export type BaseLayer = Omit<Layer, 'active'>;

export type LocationRequestState = 'idle' | 'locating' | 'error';

export interface Resonator {
  direction: string;
  level: number;
  energy: number;
  maxEnergy: number;
  healthPct: number;
  levelColor: string;
}

/**
 * IITC sends null for all fields but `isLoading` when no portal is selected.
 * `isNeutral` is not sent, the bridge derives it from the team
 */
export interface PortalStatus {
  guid: string | null;
  team: string | null;
  level: number | null;
  isNeutral: boolean;
  title: string | null;
  // Percent
  health: number | null;
  // By compass direction, null for an empty slot
  resonators: (Resonator | null)[] | null;
  levelColor: string | null;
  isLoading: boolean;
}

export interface MapStatus {
  portalLevels: {
    hasPortals: boolean;
    minLinkLength: number;
    formattedLength: string;
  };
  mapStatus: {
    short: string | null;
    long: string | null;
    progress: number;
    progressPercent: number | null;
  };
  requests: {
    active: number;
    failed: number;
    hasActive: boolean;
    hasFailed: boolean;
  };
}

export interface MapState {
  baseLayerSelected: number;
  baseLayersList: BaseLayer[];
  overlayLayers: Layer[];
  highlightersList: string[];
  highlighterSelected: string;
  location: UserPosition;
  isFollowingUser: boolean;
  locationRequestState: LocationRequestState;
  injectPlugin: Partial<PluginScriptFile>;
  portalStatus: PortalStatus;
  mapStatus: MapStatus;
  internalHostnames: string[];
}

// Google base layers need a Maps API token IITC extracts from intel.ingress.com,
// which the demo server can't provide, so they are dropped in demo mode.
const isGoogleBaseLayer = (name: string) => typeof name === 'string' && name.startsWith('Google');

export const map = {
  namespaced: true,
  state: (): MapState => ({
    baseLayerSelected: 0,
    baseLayersList: [],
    overlayLayers: [],
    highlightersList: ['No Highlights'],
    highlighterSelected: 'No Highlights',
    location: { lat: 0, lng: 0, accuracy: 0 },
    isFollowingUser: false,
    locationRequestState: 'idle',
    injectPlugin: {},
    portalStatus: {
      guid: null,
      team: 'N',
      level: 0,
      isNeutral: true,
      title: 'No portal selected',
      health: 0,
      resonators: null,
      levelColor: null,
      isLoading: false,
    },
    mapStatus: {
      portalLevels: {
        hasPortals: false,
        minLinkLength: 0,
        formattedLength: '0m',
      },
      mapStatus: {
        short: null,
        long: null,
        progress: 1,
        progressPercent: 100,
      },
      requests: {
        active: 0,
        failed: 0,
        hasActive: false,
        hasFailed: false,
      },
    },
    internalHostnames: [...INITIAL_INTERNAL_HOSTNAMES],
  }),
  mutations: {
    SET_BASE_LAYER_SELECTED(state, index: number) {
      state.baseLayerSelected = index;
    },
    SET_BASE_LAYERS_LIST(state, layers: BaseLayer[]) {
      // IITC resends the list with every layer toggle: a new array would rebuild the panel list
      const existing = state.baseLayersList;
      const same =
        existing.length === layers.length &&
        layers.every((l, i) => l.layerId === existing[i].layerId && l.name === existing[i].name);
      if (!same) {
        state.baseLayersList = layers;
      }
    },
    SET_OVERLAY_LAYERS(state, layers: Layer[]) {
      const existing = state.overlayLayers;
      const sameStructure =
        existing.length === layers.length &&
        layers.every((l, i) => l.layerId === existing[i].layerId);
      if (!sameStructure) {
        state.overlayLayers = layers;
        return;
      }
      // Same layer set - update only changed properties in-place so that
      // computed properties depending on the array reference don't invalidate.
      layers.forEach((layer, i) => {
        if (existing[i].active !== layer.active) existing[i].active = layer.active;
        if (existing[i].name !== layer.name) existing[i].name = layer.name;
      });
    },
    SET_OVERLAY_LAYER_PROPERTY(state, { index, active }: { index: number; active: boolean }) {
      state.overlayLayers[index].active = active;
    },
    SET_LOCATION(state, location: UserPosition) {
      state.location = location;
    },
    SET_FOLLOWING_USER(state, following: boolean) {
      state.isFollowingUser = following;
    },
    SET_LOCATION_REQUEST_STATE(state, requestState: LocationRequestState) {
      state.locationRequestState = requestState;
    },
    SET_INJECT_PLUGIN(state, plugin: PluginScriptFile) {
      state.injectPlugin = plugin;
    },
    ADD_HIGHLIGHTER(state, name: string) {
      if (!state.highlightersList.includes(name)) {
        state.highlightersList.push(name);
      }
    },
    SET_ACTIVE_HIGHLIGHTER(state, name: string) {
      state.highlighterSelected = name;
    },
    RESET_HIGHLIGHTERS(state) {
      state.highlightersList = ['No Highlights'];
      state.highlighterSelected = 'No Highlights';
    },
    SET_PORTAL_STATUS(state, data: PortalStatus | null) {
      // If no data (or null), reset to default state
      if (!data) {
        state.portalStatus = {
          guid: null,
          team: 'N',
          level: 0,
          isNeutral: true,
          title: 'No portal selected',
          health: 0,
          resonators: null, // Reset to null for lazy initialization
          levelColor: null,
          isLoading: false,
        };
      } else {
        // Update with data from IITC
        state.portalStatus = { ...data };
      }
    },
    SET_MAP_STATUS(state, data: MapStatus | null) {
      if (data) {
        state.mapStatus = { ...data };
      }
    },
    ADD_INTERNAL_HOSTNAME(state, domain: string) {
      if (!state.internalHostnames.includes(domain)) {
        state.internalHostnames.push(domain);
      }
    },
    RESET_INTERNAL_HOSTNAMES(state) {
      state.internalHostnames = [...INITIAL_INTERNAL_HOSTNAMES];
    },
  },
  actions: {
    setBaseLayers({ commit, dispatch, rootState }, baseLayers: Layer[]) {
      const inDemo = isDemoUrl(rootState.ui.currentUrl);
      const visible = inDemo
        ? baseLayers.filter(layer => !isGoogleBaseLayer(layer.name))
        : baseLayers;

      const layers: BaseLayer[] = [];
      let activeId = 0;
      let hasActive = false;

      visible.forEach(layer => {
        layers.push({
          name: layer.name,
          layerId: layer.layerId,
        });

        if (layer.active === true) {
          activeId = layer.layerId;
          hasActive = true;
        }
      });

      commit('SET_BASE_LAYERS_LIST', layers);

      if (inDemo && !hasActive && layers.length > 0) {
        // Active base map was a filtered-out Google layer -
        // switch IITC to the first remaining one
        dispatch('setActiveBaseLayer', layers[0].layerId);
      } else {
        commit('SET_BASE_LAYER_SELECTED', activeId);
      }
    },
    setActiveBaseLayer({ commit }, index: number) {
      commit('SET_BASE_LAYER_SELECTED', index);
    },
    setOverlayLayers({ commit }, layers: Layer[]) {
      commit('SET_OVERLAY_LAYERS', layers);
    },
    setOverlayLayerProperty({ commit }, property: { index: number; active: boolean }) {
      commit('SET_OVERLAY_LAYER_PROPERTY', property);
    },
    setLocation({ commit }, location: UserPosition) {
      commit('SET_LOCATION', location);
    },
    setFollowingUser({ commit }, following: boolean) {
      commit('SET_FOLLOWING_USER', following);
    },
    setLocationRequestState({ commit }, requestState: LocationRequestState) {
      commit('SET_LOCATION_REQUEST_STATE', requestState);
    },
    setInjectPlugin({ commit }, plugin: PluginScriptFile) {
      commit('SET_INJECT_PLUGIN', plugin);
    },
    addHighlighter({ commit }, name: string) {
      commit('ADD_HIGHLIGHTER', name);
    },
    setActiveHighlighter({ commit, state }, name: string) {
      if (state.highlighterSelected !== name) {
        commit('SET_ACTIVE_HIGHLIGHTER', name);
      }
    },
    resetHighlighters({ commit }) {
      commit('RESET_HIGHLIGHTERS');
    },
    setPortalStatus({ commit }, data: PortalStatus | null) {
      commit('SET_PORTAL_STATUS', data);
    },
    setMapStatus({ commit }, data: MapStatus | null) {
      commit('SET_MAP_STATUS', data);
    },
    addInternalHostname({ commit }, domain: string) {
      if (typeof domain !== 'string') return;
      // Subdomains always match, so "*.example.com" and ".example.com" mean "example.com"
      const hostname = domain
        .trim()
        .toLowerCase()
        .replace(/^\*?\./, '');
      if (hostname) {
        commit('ADD_INTERNAL_HOSTNAME', hostname);
      }
    },
    resetInternalHostnames({ commit }) {
      commit('RESET_INTERNAL_HOSTNAMES');
    },
    /**
     * Handle location tracking enable/disable
     */
    async setLocationTracking({ dispatch }, enabled: boolean) {
      if (enabled) {
        // Start continuous GPS tracking
        await dispatch('startLocationTracking');
      } else {
        // Stop GPS tracking and reset follow mode
        await dispatch('stopLocationTracking');
        await dispatch('setFollowingUser', false);
      }
    },
    /**
     * Start continuous location tracking
     */
    async startLocationTracking({ rootState }) {},
    /**
     * Stop location tracking
     */
    async stopLocationTracking({ rootState }) {},
    /**
     * Trigger locate from GPS instance
     */
    async triggerUserLocate({ rootState }) {},
    /**
     * Use built-in map locate function
     */
    async locateMapOnce(
      { commit },
      { lat, lng, persistentZoom }: { lat: number; lng: number; persistentZoom: boolean }
    ) {},
    /**
     * Trigger locate action in `user-location` plugin
     */
    async userLocationLocate(
      { commit },
      { lat, lng, accuracy, persistentZoom }: UserPosition & { persistentZoom: boolean }
    ) {},
    /**
     * Update user orientation in `user-location` plugin
     */
    async userLocationOrientation({ commit }, { direction }: { direction: number | null }) {},
    /**
     * Execute JavaScript code in WebView
     */
    async executeJavaScript({ commit }, code: string) {},
  },
  getters: {
    isFollowingUser: state => state.isFollowingUser,
  },
} satisfies StoreModule<MapState>;
