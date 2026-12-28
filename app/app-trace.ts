// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

import { Trace, type TraceWriter } from '@nativescript/core';
import store from './store';

/**
 * Check if a log message is intended only for external developer debugging
 * and should not be displayed in the in-app debug console
 */
function isDeveloperOnlyLog(message: unknown): boolean {
  return (
    typeof message === 'string' &&
    (message.startsWith('{NSVue') ||
      message.startsWith('[WebView') ||
      // NativeScript default ConsoleTraceWriter pipes trace output as "Category: message"
      /^(?:Debug|Info|Warning|Error): /.test(message))
  );
}

/**
 * Format log arguments to string representation consistently across all log types
 */
function formatLogArguments(args: unknown[]): string {
  return args
    .map(arg => {
      if (arg === null) return 'null';
      if (arg === undefined) return 'undefined';

      // Special handling for Error objects
      if (arg instanceof Error) {
        return String(arg);
      }

      if (typeof arg === 'object') {
        try {
          return JSON.stringify(arg);
        } catch (e) {
          return String(arg);
        }
      }
      return String(arg);
    })
    .join(' ');
}

/**
 * Factory function to create console method wrappers
 */
function createConsoleWrapper(originalMethod: (...args: unknown[]) => void, logType: string) {
  return function (...args: unknown[]) {
    const message = formatLogArguments(args);

    // Call original method to maintain development visibility
    if (originalMethod) {
      originalMethod.apply(console, args);
    }

    // Skip storing developer-only logs
    if (isDeveloperOnlyLog(message)) {
      return;
    }

    // Add to store with app source
    store.dispatch('debug/addLog', {
      type: logType,
      message: message,
      timestamp: Date.now(),
      source: 'app',
      category: 'console',
    });
  };
}

/**
 * Initialize Trace system to capture application logs
 */
export function initializeTracing(): void {
  // Define trace categories we want to capture
  Trace.addCategories(Trace.categories.Debug);
  Trace.addCategories(Trace.categories.Error);
  Trace.addCategories(Trace.categories.Binding);
  Trace.addCategories(Trace.categories.BindingError);

  const originalConsole = {
    log: console.log,
    warn: console.warn,
    error: console.error,
    info: console.info,
    debug: console.debug || console.log,
  };

  // Create custom trace writer that will forward logs to our store
  const DebugConsoleTraceWriter: TraceWriter = {
    write(message: string | Error, category, type) {
      let logType: string;

      switch (type) {
        case Trace.messageType.error:
          originalConsole.error(`[${category}] ${message}`);
          logType = 'error';
          break;
        case Trace.messageType.warn:
          originalConsole.warn(`[${category}] ${message}`);
          logType = 'warn';
          break;
        case Trace.messageType.info:
          originalConsole.info(`[${category}] ${message}`);
          logType = 'info';
          break;
        default:
          originalConsole.log(`[${category}] ${message}`);
          logType = 'debug';
      }

      // Skip storing framework logs, but they remain visible in console
      if (isDeveloperOnlyLog(message)) {
        return;
      }

      // Forward to store with app source
      store.dispatch('debug/addLog', {
        type: logType,
        message: message,
        timestamp: Date.now(),
        source: 'app',
        category: category,
      });
    },
  };

  // Override console methods using factory function
  console.log = createConsoleWrapper(originalConsole.log, 'log');
  console.warn = createConsoleWrapper(originalConsole.warn, 'warn');
  console.error = createConsoleWrapper(originalConsole.error, 'error');
  console.info = createConsoleWrapper(originalConsole.info, 'info');
  console.debug = createConsoleWrapper(originalConsole.debug, 'debug');

  // Register our trace writer and enable tracing
  Trace.addWriter(DebugConsoleTraceWriter);
  Trace.enable();
}
