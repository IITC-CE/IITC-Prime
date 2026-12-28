// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

import { l } from '@nativescript-community/l';
import type { StoreModule } from '../types';

export interface Pane {
  name: string;
  label: string;
  icon: string;
}

export interface NavigationState {
  panes: Pane[];
  currentPane: string;
  dialogStack: string[];
}

export const DEFAULT_PANES: Pane[] = [
  { name: 'all', label: l('nav.pane.chat_all'), icon: 'ms-campaign' },
  { name: 'faction', label: l('nav.pane.chat_faction'), icon: 'ms-group' },
  { name: 'alerts', label: l('nav.pane.alerts'), icon: 'ms-notifications' },
  { name: 'info', label: l('nav.pane.info'), icon: 'ms-info' },
  { name: 'map', label: l('nav.pane.map'), icon: 'ms-map' },
];

export const navigation = {
  namespaced: true,
  state: (): NavigationState => ({
    panes: [...DEFAULT_PANES],
    currentPane: 'map',
    // Open IITC dialog IDs, focused one last
    dialogStack: [],
  }),
  getters: {
    topDialog: state => state.dialogStack[state.dialogStack.length - 1] ?? null,
  },
  mutations: {
    ADD_PANE(state, pane: Pane) {
      state.panes.push(pane);
    },
    SET_CURRENT_PANE(state, name: string) {
      state.currentPane = name;
    },
    RESET_PANES(state) {
      state.panes = [...DEFAULT_PANES];
      state.currentPane = 'map';
    },
    DIALOG_OPENED(state, id: string) {
      if (!state.dialogStack.includes(id)) {
        state.dialogStack.push(id);
      }
    },
    DIALOG_CLOSED(state, id: string) {
      state.dialogStack = state.dialogStack.filter(d => d !== id);
    },
    DIALOG_FOCUSED(state, id: string) {
      state.dialogStack = [...state.dialogStack.filter(d => d !== id), id];
    },
    RESET_DIALOGS(state) {
      state.dialogStack = [];
    },
  },
  actions: {
    addPane({ commit }, pane: Pane) {
      commit('ADD_PANE', pane);
    },
    setCurrentPane({ commit }, name: string) {
      commit('SET_CURRENT_PANE', name);
    },
    resetPanes({ commit }) {
      commit('RESET_PANES');
    },
    dialogOpened({ commit }, id: string) {
      commit('DIALOG_OPENED', id);
    },
    dialogClosed({ commit }, id: string) {
      commit('DIALOG_CLOSED', id);
    },
    dialogFocused({ commit }, id: string) {
      commit('DIALOG_FOCUSED', id);
    },
    resetDialogs({ commit }) {
      commit('RESET_DIALOGS');
    },
    // Drop now: a quick second back press must not hit the same dialog before dialogclose arrives
    closeDialog({ commit }, id: string) {
      commit('DIALOG_CLOSED', id);
    },
  },
} satisfies StoreModule<NavigationState>;
