// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

import { Observable, Screen, type EventData, type View } from '@nativescript/core';

export interface LayoutConfig {
  /** Panel width when docked to the side on wide screens */
  sidePanelWidth: number;
  bottomPadding: number;
}

/** Sizes in DIPs */
export interface LayoutDimensions {
  availableWidth: number;
  availableHeight: number;
  bottomPadding: number;
  panelWidth: number;
}

export interface LayoutChangedEventData extends EventData {
  dimensions: LayoutDimensions;
  previousDimensions: LayoutDimensions;
}

/**
 * LayoutService - Manages application layout calculations based on actual measurements
 *
 * This service handles measuring the available screen space and
 * calculating various layout dimensions based on the current screen state.
 */
class LayoutService extends Observable {
  private config: LayoutConfig;
  private _dimensions: LayoutDimensions;

  constructor(options: Partial<LayoutConfig> = {}) {
    super();

    // Default configuration
    this.config = {
      sidePanelWidth: 425,
      bottomPadding: 100,
      ...options,
    };

    // Current screen dimensions
    this._dimensions = {
      availableWidth: 0,
      availableHeight: 0,
      bottomPadding: this.config.bottomPadding,
      panelWidth: 0,
    };
  }

  /**
   * Get the current layout dimensions
   * @returns All calculated layout dimensions
   */
  get dimensions(): LayoutDimensions {
    return { ...this._dimensions };
  }

  /**
   * Initialize with default screen dimensions
   * Called when component is created but before rootLayout is available
   */
  initWithDefaults(): void {
    const { widthDIPs, heightDIPs } = Screen.mainScreen;
    this._updateDimensions(widthDIPs, heightDIPs);
  }

  /**
   * Measure the actual available size from the root container
   * Call this from the layoutChanged event of RootLayout
   *
   * @param rootView - Reference to the root NativeView element
   */
  measureLayout(rootView: View | undefined): void {
    if (!rootView) {
      console.error('LayoutService: No rootView provided to measureLayout');
      return;
    }

    // Get the real dimensions of the container
    const measuredWidth = rootView.getMeasuredWidth();
    const measuredHeight = rootView.getMeasuredHeight();

    // Get screen scale from Screen.mainScreen
    const scale = Screen.mainScreen.scale;

    // Calculate available space in DIPs (device-independent pixels)
    const width = measuredWidth / scale;
    const height = measuredHeight / scale;

    // Update all layout calculations
    this._updateDimensions(width, height);
  }

  /**
   * Update all layout dimensions based on the available screen space
   *
   * @param width - Available width in DIPs
   * @param height - Available height in DIPs
   */
  private _updateDimensions(width: number, height: number): void {
    // Store previous values for comparison
    const previousDimensions = { ...this._dimensions };

    const bottomPadding = this._calculateBottomPadding(width);
    const panelWidth = this._calculatePanelWidth(width);

    // Update dimensions
    this._dimensions = {
      availableWidth: width,
      availableHeight: height,
      bottomPadding,
      panelWidth,
    };

    // Notify listeners if important dimensions have changed
    if (this._hasDimensionsChanged(previousDimensions, this._dimensions)) {
      this.notify({
        eventName: 'layoutChanged',
        object: this,
        dimensions: this._dimensions,
        previousDimensions,
      });
    }
  }

  /**
   * Panel docks to the side (vs. full width) only when the screen is wide
   * enough to leave the map comparable room. Independent of orientation.
   *
   * @param width - Available width
   */
  private _shouldDockPanelToSide(width: number): boolean {
    return width >= this.config.sidePanelWidth * 1.8;
  }

  /**
   * Calculate bottom padding based on available width.
   * A side-docked panel doesn't overlap the content below it, so no padding.
   *
   * @param width - Available width
   * @returns Calculated bottom padding
   */
  private _calculateBottomPadding(width: number): number {
    return this._shouldDockPanelToSide(width) ? 0 : this.config.bottomPadding;
  }

  /**
   * Calculate panel width based on available width
   *
   * @param width - Available width
   * @returns Calculated panel width
   */
  private _calculatePanelWidth(width: number): number {
    return this._shouldDockPanelToSide(width) ? this.config.sidePanelWidth : width;
  }

  /**
   * Check if important dimensions have changed
   *
   * @param prev - Previous dimensions
   * @param curr - Current dimensions
   * @returns Whether important dimensions have changed
   */
  private _hasDimensionsChanged(prev: LayoutDimensions, curr: LayoutDimensions): boolean {
    return (
      Math.abs(prev.availableWidth - curr.availableWidth) > 1 ||
      Math.abs(prev.availableHeight - curr.availableHeight) > 1 ||
      prev.bottomPadding !== curr.bottomPadding ||
      prev.panelWidth !== curr.panelWidth
    );
  }

  /**
   * Add a listener for layout change events
   *
   * @param callback - Function to call when layout changes
   * @returns Function to remove the listener
   */
  addLayoutChangeListener(callback: (data: LayoutChangedEventData) => void): () => void {
    this.on('layoutChanged', callback);
    return () => this.off('layoutChanged', callback);
  }

  /**
   * Reset the service state
   * Useful when navigating between pages
   */
  reset(): void {
    this._dimensions = {
      availableWidth: 0,
      availableHeight: 0,
      bottomPadding: this.config.bottomPadding,
      panelWidth: 0,
    };
  }
}

// Create a default instance with standard configuration
export const layoutService = new LayoutService();

// Also export the class for custom instances
export { LayoutService };
