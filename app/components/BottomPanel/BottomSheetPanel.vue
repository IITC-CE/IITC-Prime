// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

<template>
  <BottomSheet
    v-model="stepIndexLocal"
    :steps="steps"
    scrollViewId="panelScrollView"
    :gestureEnabled="gestureEnabled"
    backdropColor="rgba(0, 0, 0, 0.3)"
    :translationFunction="backdropTranslationFunction"
    @loaded="$emit('bottomSheetReady', $event.object)"
  >
    <!-- Main content area (slot for WebView from parent) -->
    <GridLayout width="100%" height="100%">
      <slot />
    </GridLayout>

    <!-- Bottom Sheet Content -->
    <GridLayout
      nodeRole="bottomSheet"
      class="panel-container"
      rows="auto, auto, *"
      :marginLeft="effectiveLeftInset"
      :width="panelWidth ? panelWidth - effectiveLeftInset : '100%'"
      height="100%"
      :style="{ paddingBottom: effectiveListPaddingBottom }"
    >
      <!-- Header with drag indicator -->
      <StackLayout row="0" class="panel-header">
        <Label class="panel-header-line" />
      </StackLayout>

      <!-- Control buttons -->
      <GridLayout row="1" class="panel-buttons" columns="auto, *, auto, auto, auto">
        <!-- Quick Access Button / Back Button -->
        <ControlButton
          col="0"
          :text="$filters.fonticon(isMapPane ? 'ms-menu' : 'ms-arrow-back')"
          :accessibilityLabel="$L(isMapPane ? 'panel.menu' : 'panel.back_to_map')"
          :active="isPanelOpen && (activeButton === 'quick' || activeButton === null)"
          @tap="isMapPane ? handleControlButtonTap('quick') : handleBackToMap()"
        />

        <!-- App Name / Pane Title -->
        <Label col="1" :text="panelTitle" class="panel-title-label" verticalAlignment="center" />

        <!-- Paste from Clipboard Button (visible when a URL is detected in clipboard) -->
        <ControlButton
          col="2"
          :text="$filters.fonticon('ms-content-paste')"
          :accessibilityLabel="$L('panel.paste_link')"
          :visible="hasClipboardLink"
          @tap="onPasteClipboard"
        />

        <!-- Location Button -->
        <ControlButton
          col="3"
          :text="$filters.fonticon(locationButtonIcon)"
          :accessibilityLabel="$L('panel.my_location')"
          :visible="isIitcLoaded"
          :loading="isLocating"
          @tap="onLocate"
        />

        <!-- Layers Button -->
        <ControlButton
          col="4"
          :text="$filters.fonticon('ms-layers')"
          :accessibilityLabel="$L('panel.layers')"
          :visible="isIitcLoaded"
          :active="isPanelOpen && activeButton === 'layers'"
          @tap="handleControlButtonTap('layers')"
        />
      </GridLayout>

      <!-- Content area -->
      <AppControlListView row="2" id="panelScrollView" :listItems="currentListItems" />
    </GridLayout>
  </BottomSheet>
</template>

<script lang="ts">
import { mapState, mapActions, mapGetters } from 'vuex';
import AppControlListView from '@/components/BottomPanel/ControlPanel/ControlListView.vue';
import ControlButton from '@/components/BottomPanel/ControlButton.vue';
import { ControlPanelDataService } from '@/components/BottomPanel/ControlPanel/services/controlPanelDataService';
import { Application, isIOS, isAndroid } from '@nativescript/core';
import { Toasty } from '@triniwiz/nativescript-toasty';
import { l } from '@nativescript-community/l';
import { layoutService } from '~/utils/layout-service';
import { readClipboardText } from '~/utils/platform/system';
import { hasClipboardUrl } from '~/utils/clipboard';
import { isSupportedDeepLinkUrl, processDeepLink } from '~/utils/deep-links';

export default {
  name: 'BottomSheetPanel',

  components: {
    AppControlListView,
    ControlButton,
  },

  emits: ['bottomSheetReady'],

  props: {
    isVisible: {
      type: Boolean,
      default: true,
    },
    gestureEnabled: {
      type: Boolean,
      default: true,
    },
    panelWidth: {
      type: Number,
      default: 0,
    },
    navBarHeight: {
      type: Number,
      default: 0,
    },
    safeAreaLeftInset: {
      type: Number,
      default: 0,
    },
    safeAreaRightInset: {
      type: Number,
      default: 0,
    },
    listBottomPadding: {
      type: Number,
      default: 0,
    },
    // (progress from BOTTOM to MIDDLE, distance sunk below BOTTOM) => translation data for views
    // outside the sheet
    followerTrData: {
      type: Function,
      default: null,
    },
  },

  data() {
    return {
      screenHeight: this._getScreenHeight(),
      stepIndexLocal: 0,
      lastStepIndex: 0,
      _activeButton: null,
      removeLayoutListener: null,
      hasClipboardLink: false,
      _locationErrorTimer: null,
      _boundAndroidActivityResumedHandler: null,
      PANEL_CLOSED_HEIGHT: 110, // Visible height when panel is in BOTTOM position
    };
  },

  computed: {
    ...mapState({
      storedActivePanel: state => state.ui.activePanel,
      isPanelOpen: state => state.ui.panelState.isOpen,
      isIitcLoaded: state => state.ui.isIitcLoaded,
      panelCommand: state => state.ui.panelCommand,
      currentPane: state => state.navigation.currentPane,
      panes: state => state.navigation.panes,
      locationRequestState: state => state.map.locationRequestState,
    }),

    ...mapGetters('map', ['isFollowingUser']),

    /**
     * On iOS, ui-persistent-bottomsheet sets iosOverflowSafeAreaEnabled=false on the
     * bottomSheet child, so iOS automatically constrains it to the safe area.
     * We must not add marginLeft on iOS or the inset would be applied twice.
     */
    effectiveLeftInset() {
      return isIOS ? 0 : this.safeAreaLeftInset;
    },

    /**
     * Check if current pane is map
     */
    isMapPane() {
      return this.currentPane === 'map';
    },

    /**
     * Get panel title - app name for map pane, pane label for others
     * Always uses the release name, not the native app label (which may be
     * suffixed "Beta"/"Debug"), so it isn't mistaken for the update channel setting.
     */
    panelTitle() {
      if (this.isMapPane) {
        return l('app.name.release');
      }

      const pane = this.panes.find(p => p.name === this.currentPane);
      return pane ? pane.label : '';
    },

    /**
     * Active button state
     */
    activeButton: {
      get() {
        return this._activeButton || this.storedActivePanel;
      },
      set(value) {
        this._activeButton = value;
      },
    },

    /**
     * Whether a location request is currently in progress
     */
    isLocating() {
      return this.locationRequestState === 'locating';
    },

    /**
     * Determine location button icon based on request state and follow mode
     */
    locationButtonIcon() {
      if (this.locationRequestState === 'error') {
        return 'ms-warning'; // Location could not be determined
      }
      return this.isFollowingUser
        ? 'ms-my-location' // Following mode icon
        : 'ms-near-me'; // Regular locate icon
    },

    /**
     * Generate list items for current active button
     */
    currentListItems() {
      return ControlPanelDataService.generateListData(this.activeButton, this.$store);
    },

    /**
     * Steps for bottom sheet positions: [HIDDEN, BOTTOM, MIDDLE, TOP]
     */
    steps() {
      const height = this.screenHeight || 800;
      const middlePosition = height / 2;
      const topPosition = height - 50;
      // Bottom step extends behind the nav bar so panel content stays above it
      const bottomStep = this.PANEL_CLOSED_HEIGHT + this.navBarHeight;

      return [0, bottomStep, middlePosition, topPosition];
    },

    /**
     * Keeps backdrop fully transparent at HIDDEN and BOTTOM steps,
     * then fades in smoothly from BOTTOM to TOP.
     */
    backdropTranslationFunction() {
      return (value, max, progress) => {
        const [, bottomStep = 0, middleStep = 0] = this.steps;
        const threshold = max > 0 ? bottomStep / max : 0;
        const opacity = progress <= threshold ? 0 : (progress - threshold) / (1 - threshold);
        const data = {
          bottomSheet: { translateY: value },
          backDrop: { opacity },
        };
        if (this.followerTrData) {
          const span = middleStep - bottomStep;
          const opening = span > 0 ? (progress * max - bottomStep) / span : 0;
          // From value, not progress: it includes the iOS safe area the hidden sheet goes under
          const sunk = Math.max(bottomStep + value, 0);
          Object.assign(data, this.followerTrData(Math.min(Math.max(opening, 0), 1), sunk));
        }
        return data;
      };
    },

    /**
     * Effective bottom padding for the panel content area.
     * listBottomPadding reserves space above MapStateBar/navBar.
     * The extra gap (screenHeight - topPosition) compensates for the portion
     * of the list that extends below the visible screen at TOP position,
     * ensuring content can scroll far enough to clear the MapStateBar.
     */
    effectiveListPaddingBottom() {
      const topPosition = this.steps[this.steps.length - 1];
      const topGap = (this.screenHeight || 800) - topPosition;
      return this.listBottomPadding + topGap;
    },
  },

  watch: {
    storedActivePanel(newValue) {
      this._activeButton = newValue;
    },

    /**
     * Watch isMapPane to collapse panel when switching to non-map panes
     */
    isMapPane(newValue) {
      if (!newValue) {
        // Switched to non-map pane - collapse panel to BOTTOM position
        this.$nextTick(() => {
          this.stepIndexLocal = 1; // BOTTOM
        });
      }
    },

    /**
     * Watch isVisible prop to handle keyboard open/close
     */
    isVisible(newValue, oldValue) {
      if (!newValue && oldValue) {
        // Keyboard opened - hide panel
        this.$nextTick(() => {
          this.stepIndexLocal = 0; // HIDDEN
        });
      } else if (newValue && !oldValue) {
        // Keyboard closed - restore panel to previous position
        if (this.lastStepIndex > 0) {
          this.$nextTick(() => {
            this.stepIndexLocal = this.lastStepIndex;
          });
        }
      }
    },

    /**
     * Watch stepIndexLocal changes and sync to store
     */
    stepIndexLocal(newIndex) {
      // Validate index
      if (newIndex === undefined || newIndex === null) return;

      // Steps: [HIDDEN, BOTTOM, MIDDLE, TOP]
      const positions = ['HIDDEN', 'BOTTOM', 'MIDDLE', 'TOP'];

      // Save position if not HIDDEN
      if (newIndex > 0) {
        this.lastStepIndex = newIndex;
      }

      const position = positions[newIndex] || positions[0];
      const stepValue = this.steps && this.steps[newIndex] !== undefined ? this.steps[newIndex] : 0;

      this.setPanelPosition({
        position: position,
        value: stepValue,
      });

      // Panel is open if MIDDLE or TOP
      this.setPanelOpenState(newIndex > 1);
    },

    /**
     * Surface a failed location request: toast + auto-clear the error icon
     */
    locationRequestState(newState) {
      clearTimeout(this._locationErrorTimer);
      if (newState === 'error') {
        new Toasty({ text: this.$L('location.toast.failed') }).show();
        this._locationErrorTimer = setTimeout(() => {
          this.$store.dispatch('map/setLocationRequestState', 'idle');
        }, 2000);
      }
    },

    /**
     * Watch for panel commands from store
     */
    panelCommand: {
      handler(command) {
        if (!command || !command.action) return;

        switch (command.action) {
          case 'open':
            this.handleOpenCommand();
            break;
          case 'close':
            this.handleCloseCommand();
            break;
        }
      },
      deep: true,
    },
  },

  methods: {
    ...mapActions({
      setActivePanel: 'ui/setActivePanel',
      switchPanel: 'ui/switchPanel',
      setPanelPosition: 'ui/setPanelPosition',
      setPanelOpenState: 'ui/setPanelOpenState',
    }),

    /**
     * Get screen height from layout service (0 until first measurement)
     */
    _getScreenHeight() {
      return layoutService.dimensions.availableHeight;
    },

    /**
     * Set active button and update panel state
     */
    setActiveButton(button) {
      // If panel is closed, open with the selected button
      if (!this.isPanelOpen) {
        this.switchPanel(button);
        this.$nextTick(() => {
          this.stepIndexLocal = 2; // MIDDLE
        });
        return;
      }

      // Switch to different panel
      this.switchPanel(button);
    },

    /**
     * Handle back button to return to map pane
     */
    handleBackToMap() {
      this.$store.dispatch('navigation/setCurrentPane', 'map');
    },

    /**
     * Handle control button tap
     */
    handleControlButtonTap(buttonName) {
      const isActive =
        this.isPanelOpen &&
        (buttonName === 'quick'
          ? this.activeButton === 'quick' || this.activeButton === null
          : this.activeButton === buttonName);

      // Tapping the active button closes the panel to BOTTOM
      if (isActive) {
        this.setActivePanel(null);
        this.$nextTick(() => {
          this.stepIndexLocal = 1; // BOTTOM
        });
        return;
      }

      this.setActiveButton(buttonName);
    },

    /**
     * Handle location button tap
     */
    async onLocate() {
      // Ignore taps while a request is in progress to avoid stacking GPS lookups
      if (this.isLocating) return;
      await this.$store.dispatch('map/triggerUserLocate');
    },

    /**
     * Handle open panel command
     */
    handleOpenCommand() {
      if (this.stepIndexLocal >= 2) return; // Already open (MIDDLE or TOP)

      this.$nextTick(() => {
        this.stepIndexLocal = 2; // MIDDLE
      });

      // Set default panel if none is active
      if (this.activeButton === null) {
        this.setActivePanel('quick');
      }
    },

    /**
     * Handle close panel command
     */
    handleCloseCommand() {
      if (this.stepIndexLocal === 1) return; // Already at BOTTOM

      this.$nextTick(() => {
        this.stepIndexLocal = 1; // BOTTOM
      });
    },

    /**
     * Handle layout changes from layout service
     */
    handleLayoutChange(event) {
      const { dimensions } = event;
      this.screenHeight = dimensions.availableHeight;
    },

    /**
     * Detect whether the clipboard currently contains a URL
     */
    async refreshClipboardLinkState() {
      try {
        const result = await hasClipboardUrl();
        this.hasClipboardLink = result;
      } catch (error) {
        console.error('[BottomSheetPanel] Error checking clipboard:', error);
        this.hasClipboardLink = false;
      }
    },

    /**
     * Handle paste button tap - read clipboard and, if it holds a supported
     * deep link, process it (navigate to intel URL or install plugin).
     */
    async onPasteClipboard() {
      try {
        const url = readClipboardText();
        if (isSupportedDeepLinkUrl(url)) {
          processDeepLink(url);
        } else {
          new Toasty({ text: 'Unsupported or invalid URL in clipboard' }).show();
        }
      } catch (error) {
        console.error('[BottomSheetPanel] Error pasting clipboard URL:', error);
      } finally {
        this.hasClipboardLink = false;
      }
    },

    /**
     * App resume handler.
     * iOS: refresh directly. Android: handled by the activityResumed hook
     * that schedules a Runnable on the UI thread to wait for window focus.
     */
    _onAppResume() {
      if (!isAndroid) {
        this.refreshClipboardLinkState();
      }
    },

    /**
     * Clipboard read requires window focus (Android 12+). decorView.post() queues
     * the callback after onWindowFocusChanged(true), but clipboard access is granted
     * slightly later - setTimeout(150ms) bridges that gap.
     */
    _onAndroidActivityResumed(args) {
      const activity = args?.activity || Application.android.foregroundActivity;
      const decorView = activity?.getWindow()?.getDecorView();
      if (!decorView) return;

      decorView.post(
        new java.lang.Runnable({
          run: () => setTimeout(() => this.refreshClipboardLinkState(), 150),
        })
      );
    },
  },

  created() {
    // Initialize active button from store
    this._activeButton = this.storedActivePanel || 'quick';

    // Initialize panel in BOTTOM position (visible but closed)
    this.stepIndexLocal = 1; // BOTTOM

    // Listen for layout changes
    this.removeLayoutListener = layoutService.addLayoutChangeListener(this.handleLayoutChange);

    // Clipboard check lifecycle:
    // Android: wait for activityResumed -> window focus
    // iOS: check directly
    if (isAndroid && Application.android) {
      this._boundAndroidActivityResumedHandler = this._onAndroidActivityResumed.bind(this);
      Application.android.on('activityResumed', this._boundAndroidActivityResumedHandler);
    } else {
      this.refreshClipboardLinkState();
    }

    Application.on(Application.resumeEvent, this._onAppResume);
  },

  beforeUnmount() {
    clearTimeout(this._locationErrorTimer);

    if (this.removeLayoutListener) {
      this.removeLayoutListener();
    }

    if (isAndroid && Application.android && this._boundAndroidActivityResumedHandler) {
      Application.android.off('activityResumed', this._boundAndroidActivityResumedHandler);
      this._boundAndroidActivityResumedHandler = null;
    }

    Application.off(Application.resumeEvent, this._onAppResume);
  },
};
</script>

<style scoped lang="scss">
@use '@/variables' as *;

.panel-container {
  background-color: $surface;
  color: $on-surface;
  border-radius: $radius-medium $radius-medium 0 0;
  border-color: $accent-border;
  border-top-width: 1;
}

.panel-header {
  height: 14;
  min-height: 14;
}

.panel-header-line {
  background-color: $accent-border;
  width: $spacing-xl;
  height: $spacing-xs;
  margin: 5 0;
  border-radius: $radius-small;
  horizontal-align: center;
}

.panel-buttons {
  height: 42;
  min-height: 42;
  margin: calc($spacing-panel - 5);
  margin-top: 0;
  margin-bottom: 8;
  background-color: $surface;
}

.panel-title-label {
  font-size: $font-size;
  color: $on-surface;
  margin-left: $spacing-s;
  font-weight: bold;
}
</style>
