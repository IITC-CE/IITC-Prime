// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

import type { StoreModule } from '../types';

export interface LogEntry {
  type: string;
  // An Error when one was traced
  message: string | Error;
  // Milliseconds from the app, an ISO string from the WebView
  timestamp: number | string;
  source: string;
  category?: string;
}

export interface DebugState {
  logs: LogEntry[];
  commandHistory: string[];
  historyPosition: number;
  tempCommand: string;
  maxLogEntries: number;
  maxHistoryEntries: number;
}

export const debug = {
  namespaced: true,
  state: (): DebugState => ({
    logs: [],
    commandHistory: [], // Newest last
    historyPosition: -1, // -1 while typing a new command, 0 is the newest entry
    tempCommand: '', // The unsent input, kept while browsing the history
    maxLogEntries: 100,
    maxHistoryEntries: 50,
  }),
  mutations: {
    ADD_LOG(state, log: LogEntry) {
      state.logs.push(log);
      if (state.logs.length > state.maxLogEntries) {
        state.logs.shift();
      }
    },
    CLEAR_LOGS(state) {
      state.logs = [];
    },
    ADD_COMMAND(state, command: string) {
      if (!command || command.trim() === '') return;

      // Skip if command is identical to the most recent one
      if (
        state.commandHistory.length > 0 &&
        state.commandHistory[state.commandHistory.length - 1] === command
      ) {
        return;
      }

      // Add command to the end of history array
      state.commandHistory.push(command);

      // Maintain maximum history size by removing oldest entries
      if (state.commandHistory.length > state.maxHistoryEntries) {
        state.commandHistory.shift();
      }

      // Reset to input mode after adding a command
      state.historyPosition = -1;
      state.tempCommand = '';
    },
    SET_HISTORY_POSITION(state, position: number) {
      state.historyPosition = position;
    },
    SET_TEMP_COMMAND(state, command: string) {
      state.tempCommand = command;
    },
  },
  actions: {
    addLog({ commit }, log: LogEntry) {
      commit('ADD_LOG', log);
    },
    clearLogs({ commit }) {
      commit('CLEAR_LOGS');
    },
    addCommand({ commit }, command: string) {
      commit('ADD_COMMAND', command);
    },
    navigateHistory(
      { commit, state },
      { direction, currentCommand }: { direction: number; currentCommand: string }
    ) {
      // Return empty string if history is empty
      if (state.commandHistory.length === 0) return '';

      const currentPosition = state.historyPosition;
      let newPosition;

      // Direction < 0 means down (toward newer commands)
      // Direction > 0 means up (toward older commands)
      if (direction < 0) {
        newPosition = currentPosition - 1;
      } else {
        newPosition = currentPosition + 1;
      }

      // Apply boundary constraints to position
      if (newPosition < -1) {
        // Can't go below input mode
        newPosition = -1;
      } else if (newPosition >= state.commandHistory.length) {
        // Can't go beyond oldest command
        newPosition = state.commandHistory.length - 1;
      }

      // When first moving from input mode to history, store current input
      if (currentPosition === -1 && newPosition !== -1) {
        commit('SET_TEMP_COMMAND', currentCommand || '');
      }

      // Update history position
      commit('SET_HISTORY_POSITION', newPosition);

      // When position is -1, return to input mode with saved input
      if (newPosition === -1) {
        return state.tempCommand;
      } else {
        // Convert position to actual array index (since newest is at the end)
        const historyIndex = state.commandHistory.length - 1 - newPosition;
        return state.commandHistory[historyIndex];
      }
    },
  },
} satisfies StoreModule<DebugState>;
