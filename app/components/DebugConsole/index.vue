// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

<template>
  <GridLayout rows="*, auto" class="debug-console">
    <!-- Logs list. With Liquid Glass it runs under the controls, as under system toolbars -->
    <CollectionView
      ref="logsList"
      row="0"
      :rowSpan="liquidGlass ? 2 : 1"
      class="logs-list"
      :items="displayLogs"
      :style="{ paddingTop: topInset }"
      iosOverflowSafeArea="true"
      @scroll="handleScroll"
      @scrollStarted="handleScrollStarted"
      @scrollEnd="handleScrollEnd"
      @loaded="onCollectionViewLoaded"
    >
      <template #default="{ item }">
        <StackLayout class="log-item" :class="'log-' + item.type" v-on="rowListeners(item)">
          <!-- Header row with timestamp, log level and source -->
          <Label :text="formatLogHeader(item)" once="true" class="log-header" />

          <!-- Message content -->
          <Label :text="item.message" textWrap="true" class="log-message" once="true" />
        </StackLayout>
      </template>
    </CollectionView>

    <!-- Fades logs scrolling under the status bar -->
    <StackLayout
      row="0"
      verticalAlignment="top"
      :height="topScrimHeight"
      class="top-scrim"
      @loaded="onScrimLoaded"
    />

    <!-- Controls panel wrapper to handle translation -->
    <StackLayout
      ref="controlsWrapper"
      row="1"
      :paddingBottom="navBarPadding"
      class="controls-wrapper"
      :class="{ 'controls-wrapper--liquid-glass': liquidGlass }"
      ios:clipToBounds="false"
      @loaded="onControlsLoaded"
      @layoutChanged="updateListInsets"
    >
      <ControlsPanel
        v-model:command="command"
        :commandHistory="commandHistory"
        :historyPosition="historyPosition"
        @clear="clearLogs"
        @command-executed="onCommandExecuted"
        @history-navigate="handleHistoryNavigation"
        @close="closeDebugConsole"
        @input-focus="scrollToBottom"
        ref="controlsPanel"
      />
    </StackLayout>

    <AppButton
      ref="scrollBottomBtn"
      v-show="!isAtBottom"
      icon
      class="ms fab scroll-bottom-button"
      :text="$filters.fonticon('ms-arrow-downward')"
      @tap="scrollToBottom"
    />
  </GridLayout>
</template>

<script lang="ts">
import { mapState, mapActions } from 'vuex';
import logFormattingMixin from './mixins/logFormatting';
import { copyToClipboard } from '@/utils/clipboard';
import ControlsPanel from './ControlsPanel.vue';
import AppButton from '@/components/base/AppButton.vue';
import { isAndroid, isIOS, Application, CoreTypes, Utils, unsetValue } from '@nativescript/core';
import { enableListEdgeToEdge, pressFeedback } from '@/utils/platform/ui';
import { contextMenu } from '@/utils/platform/context-menu';

// Cubic-bezier [x1, y1, x2, y2] approximating the keyboard's (non-public) easing for the
// iOS panel translation. Tune to better match the keyboard motion.
const PANEL_CURVE: [number, number, number, number] = [0.2, 0.5, 0.7, 1.0];

export default {
  components: {
    ControlsPanel,
    AppButton,
  },

  mixins: [logFormattingMixin],

  props: {
    isVisible: {
      type: Boolean,
      default: false,
    },
    isKeyboardOpen: {
      type: Boolean,
      default: false,
    },
    keyboardHeight: {
      type: Number,
      default: 0,
    },
  },

  data() {
    return {
      command: '',
      isAtBottom: true,
      isUserScrolling: false,
      logsVisible: false, // Controls whether logs should be shown or not
      localKeyboardHeight: 0,
      liquidGlass: Utils.supportsGlass(),

      _collectionView: null,
      _edgeContainers: null,
      _keyboardObserver: null,
    };
  },

  computed: {
    // Keyboard padding is primarily used by the input panel translation.
    // On iOS we use real-time localKeyboardHeight; on Android we use the prop.
    keyboardPaddingBottom() {
      const height = isIOS ? this.localKeyboardHeight : this.keyboardHeight;
      if (height <= 0) return 0;

      if (isAndroid) return height;

      const safeAreaBottom = this.$store.state.ui.screenSafeArea.bottom;
      return Math.max(0, height - safeAreaBottom);
    },

    navBarPadding() {
      if (!isAndroid) return 0;
      return this.$store.state.ui.screenSafeArea.bottom;
    },

    topInset() {
      return this.$store.state.ui.screenSafeArea.top;
    },

    // Extend a bit past the status bar
    topScrimHeight() {
      return this.topInset + 24;
    },

    ...mapState({
      logs: state => state.debug.logs,
      commandHistory: state => state.debug.commandHistory,
      historyPosition: state => state.debug.historyPosition,
    }),

    // Display logs only when both component is visible and logs should be shown.
    // Filter out app-level debug noise (framework internals like Frame/ListView traces).
    displayLogs() {
      if (!this.isVisible || !this.logsVisible) return [];
      return this.logs
        .filter(log => !(log.source === 'app' && log.type === 'debug'))
        .map(log => ({ ...log }));
    },
  },

  watch: {
    isVisible(newValue) {
      if (newValue) {
        this.logsVisible = false;

        this.$nextTick(() => {
          this.$refs.controlsPanel?.focusInput();
        });

        // Add logs with delay to prevent UI freezing
        setTimeout(() => {
          this.logsVisible = true;
        }, 10);
      } else {
        this.logsVisible = false;
      }
    },

    // Editing the command returns to the latest logs
    command() {
      if (!this.isAtBottom) this.scrollToBottom();
    },

    displayLogs() {
      if (this.isVisible && this.isAtBottom && !this.isUserScrolling) {
        this.scrollToBottom();
      }
    },

    isKeyboardOpen(newValue) {
      if (newValue && this.isAtBottom && this.isVisible && this.logsVisible) {
        this.scrollToBottom();
      }

      if (isAndroid) {
        const targetY = newValue ? -(this.keyboardPaddingBottom - this.navBarPadding) : 0;
        this._animateAndroidTranslateY(this.$refs.controlsWrapper?.nativeView, targetY, newValue);
        this._animateAndroidTranslateY(
          this.$refs.scrollBottomBtn?.$el?.nativeView,
          targetY,
          newValue
        );
      }
    },

    keyboardPaddingBottom(newVal, oldVal) {
      if (!this._collectionView) return;

      if (isAndroid) {
        // Translate list by same amount as controls panel so they stay adjacent
        const translateY = -Math.max(0, newVal - this.navBarPadding);
        this._animateAndroidTranslateY(this._collectionView, translateY, newVal > oldVal);
        return;
      }

      if (!isIOS) return;
      const nativeView = this._collectionView.ios;
      this.updateListInsets();

      // Offset shift when opening
      if (newVal > oldVal && oldVal === 0 && !this.isAtBottom) {
        const current = nativeView.contentOffset;
        nativeView.setContentOffsetAnimated(CGPointMake(current.x, current.y + newVal), false);
      }

      // Clamp offset when closing
      if (newVal === 0 && oldVal > 0) {
        const maxOffset = Math.max(
          0,
          nativeView.contentSize.height +
            nativeView.contentInset.bottom -
            nativeView.bounds.size.height
        );
        const current = nativeView.contentOffset;
        if (current.y > maxOffset) {
          nativeView.setContentOffsetAnimated(CGPointMake(current.x, maxOffset), true);
        }
      }
    },
  },

  methods: {
    ...mapActions('debug', ['clearLogs', 'addCommand', 'navigateHistory']),

    // Handle executed command from ControlsPanel
    onCommandExecuted(cmdString) {
      // Add to command history
      this.addCommand(cmdString);

      // Emit event to parent component
      this.$emit('execute-command', cmdString);

      // Scroll to bottom
      this.scrollToBottom();
    },

    async handleHistoryNavigation(params) {
      const result = await this.navigateHistory(params);
      if (result !== undefined) this.command = result;
    },

    handleScroll() {
      if (!this.isVisible) return;
      requestAnimationFrame(() => this.checkScrollPosition());
    },

    handleScrollEnd() {
      this.isUserScrolling = false;
      if (this.isVisible) this.checkScrollPosition();
    },

    handleScrollStarted() {
      this.isUserScrolling = true;
    },

    // Check if the scroll position is at the bottom
    checkScrollPosition() {
      if (!this._collectionView || !this.displayLogs.length) return;

      try {
        const lastIndex = this.displayLogs.length - 1;
        const isLastVisible = this._collectionView.isItemAtIndexVisible(lastIndex);
        const isNearLastVisible = this._collectionView.isItemAtIndexVisible(
          Math.max(0, lastIndex - 1)
        );
        this.isAtBottom = isLastVisible || isNearLastVisible;
      } catch (e) {
        this.isAtBottom = true;
      }
    },

    // Scroll to the bottom of the list
    scrollToBottom() {
      // Skip if not visible or no logs
      if (!this.isVisible || !this.displayLogs.length || !this._collectionView) return;

      requestAnimationFrame(() => {
        if (!this._collectionView || !this.displayLogs.length) return;
        try {
          const count = this.displayLogs.length;
          if (isIOS) {
            const nativeView = this._collectionView.nativeView;
            if (nativeView && nativeView.numberOfItemsInSection(0) !== count) {
              setTimeout(() => this.scrollToBottom(), 32);
              return;
            }
          }
          this._collectionView.scrollToIndex(count - 1, true);
          this.isAtBottom = true;
        } catch (e) {}
      });
    },

    // Opening: decelerate (fast start, slow end) - matches Android IME open
    // Closing: accelerate (slow start, fast end) - matches Android IME close
    _animateAndroidTranslateY(view, targetY, isOpening) {
      if (!view) return;
      view.animate({
        translate: { x: 0, y: targetY },
        duration: 200,
        curve: isOpening
          ? CoreTypes.AnimationCurve.cubicBezier(0.0, 0.0, 0.2, 1.0)
          : CoreTypes.AnimationCurve.cubicBezier(0.4, 0.0, 1.0, 1.0),
      });
    },

    closeDebugConsole() {
      this.$refs.controlsPanel?.blurInput();
      this.$store.dispatch('ui/toggleDebugMode');
    },

    onCollectionViewLoaded(args) {
      this._collectionView = args.object;
      enableListEdgeToEdge(args.object);

      if (isIOS) {
        const nativeView = this._collectionView.ios;
        nativeView.keyboardDismissMode = 1;
        nativeView.automaticallyAdjustsContentInsets = false;
        // CollectionView turns paddingTop into a section inset; keep UIKit from adding the
        // safe area on top of it
        nativeView.contentInsetAdjustmentBehavior = 2; // UIScrollViewContentInsetAdjustmentBehavior.never
      }
    },

    updateListInsets() {
      const nativeView = this._collectionView?.ios;
      if (!nativeView) return;
      let bottom = this.keyboardPaddingBottom;
      if (this.liquidGlass) {
        // The list reaches the screen bottom, under the controls and the home indicator
        const controls = this.$refs.controlsWrapper?.nativeView;
        bottom +=
          (controls?.getActualSize()?.height ?? 0) + this.$store.state.ui.screenSafeArea.bottom;
      }
      // No top content inset: paddingTop is already a section inset
      nativeView.contentInset = UIEdgeInsetsMake(0, 0, bottom, 0);
      nativeView.scrollIndicatorInsets = UIEdgeInsetsMake(this.topInset, 0, bottom, 0);
    },

    // UIKit's edge effect fades the logs under the controls; core's helper registers them
    // again whenever they reload
    onControlsLoaded(args) {
      if (!this.liquidGlass || this._edgeContainers || !this._collectionView) return;
      const { ScrollEdgeContainers } = require('@nativescript/core/ui/core/view/view-helper');
      this._edgeContainers = new ScrollEdgeContainers(this._collectionView);
      this._edgeContainers.add(args.object, 'bottom');
    },

    // Purely decorative overlay: must not intercept touches meant for the list below.
    onScrimLoaded(args) {
      if (isIOS && args.object.ios) {
        args.object.ios.userInteractionEnabled = false;
      } else if (isAndroid && args.object.android) {
        args.object.android.setClickable(false);
      }
    },

    // iOS copies from a context menu, as system lists do, and needs no toast
    rowListeners(item) {
      if (!isIOS)
        return { ...pressFeedback, longPress: args => this.copyLogOnLongPress(args, item) };
      const copy = () => copyToClipboard(this.getFullLogText(item));
      return {
        ...pressFeedback,
        ...contextMenu,
        contextMenu: args =>
          (args.actions = [{ title: this.$L('debug.copy'), icon: 'doc.on.doc', onSelect: copy }]),
      };
    },

    // Android: the ripple, which stays while the finger is down, gives way to a flash that shows
    // the copy
    async copyLogOnLongPress(args, item) {
      const view = args.object;
      view.nativeViewProtected.setPressed(false);
      view.nativeViewProtected.performHapticFeedback(
        android.view.HapticFeedbackConstants.LONG_PRESS
      );
      copyToClipboard(this.getFullLogText(item), this.$L('debug.log_copied'));
      view.backgroundColor = 'rgba(38, 166, 154, 0.3)';
      await view.animate({ backgroundColor: 'rgba(38, 166, 154, 0)', duration: 500 });
      // A cancel restores the flash color, on a row the list reuses for other items
      view.backgroundColor = unsetValue;
    },
  },

  mounted() {
    if (isIOS) {
      if (this.isKeyboardOpen) {
        this.$nextTick(() => {
          const translateY = -this.keyboardPaddingBottom;
          const wrapper = this.$refs.controlsWrapper?.nativeView;
          if (wrapper) wrapper.translateY = translateY;
          const fab = this.$refs.scrollBottomBtn?.$el?.nativeView;
          if (fab) fab.translateY = translateY;
        });
      }

      this._keyboardObserver = Application.ios.addNotificationObserver(
        UIKeyboardWillChangeFrameNotification,
        notification => {
          const userInfo = notification.userInfo;
          const frame = userInfo.objectForKey(UIKeyboardFrameEndUserInfoKey).CGRectValue;
          const duration = userInfo.objectForKey(UIKeyboardAnimationDurationUserInfoKey);
          const screenHeight = UIScreen.mainScreen.bounds.size.height;
          const height = Math.max(0, screenHeight - frame.origin.y);
          this.localKeyboardHeight = height;

          const safeAreaBottom = this.$store.state.ui.screenSafeArea.bottom;
          const translateY = -Math.max(0, height - safeAreaBottom);
          const wrapper = this.$refs.controlsWrapper?.nativeView;
          const fab = this.$refs.scrollBottomBtn?.$el?.nativeView;

          // Translate via NativeScript's translateY property (animate()), not a raw layer
          // transform: NS preserves the property across relayouts, so a multi-line paste
          // that grows the TextView can't drop the panel behind the keyboard.
          // duration === 0 is the interactive drag-to-dismiss stream - track instantly.
          if (duration > 0) {
            const opts = {
              duration: duration * 1000,
              curve: CAMediaTimingFunction.functionWithControlPoints(...PANEL_CURVE),
            };
            if (wrapper)
              wrapper.animate({ ...opts, translate: { x: 0, y: translateY } }).catch(() => {});
            if (fab) fab.animate({ ...opts, translate: { x: 0, y: translateY } }).catch(() => {});
          } else {
            if (wrapper) wrapper.translateY = translateY;
            if (fab) fab.translateY = translateY;
          }
        }
      );
    } else if (isAndroid && this.isKeyboardOpen) {
      this.$nextTick(() => {
        const wrapper = this.$refs.controlsWrapper?.nativeView;
        if (wrapper) wrapper.translateY = -(this.keyboardPaddingBottom - this.navBarPadding);
      });
    }
  },

  beforeUnmount() {
    if (this._keyboardObserver) {
      Application.ios.removeNotificationObserver(
        this._keyboardObserver,
        UIKeyboardWillChangeFrameNotification
      );
    }
  },
};
</script>

<style scoped lang="scss">
@use '@/variables' as *;

.debug-console {
  background-color: $surface;
  width: 100%;
  height: 100%;
}

.logs-list {
  background-color: $surface;
}

.top-scrim {
  background-image: linear-gradient(to bottom, rgba(0, 0, 0, 0.6), rgba(0, 0, 0, 0));
}

.log-item {
  padding: 4 8;
  border-bottom-width: 1;
  border-bottom-color: rgba(255, 255, 255, 0.1);

  &:highlighted {
    background-color: $surface-container;
  }
}

.log-header {
  color: rgba(255, 255, 255, 0.7);
  font-size: 12;
  font-family: monospace;
  height: 20;
}

.log-message {
  color: #ffffff;
  font-size: 14;
  font-family: monospace;
  padding-left: 8;
}

.log-error .log-header {
  color: #ff5252;
}

.log-error .log-message {
  color: #ff5252;
}

.log-warn .log-header {
  color: #ffd740;
}

.log-warn .log-message {
  color: #ffd740;
}

.log-info .log-header {
  color: #40c4ff;
}

.log-info .log-message {
  color: #40c4ff;
}

.log-debug .log-header {
  color: #b0bec5;
}

.log-debug .log-message {
  color: #b0bec5;
}

.log-result .log-header {
  color: #69f0ae;
}

.log-result .log-message {
  color: #69f0ae;
}

.controls-wrapper {
  background-color: $surface;
}

.controls-wrapper--liquid-glass {
  background-color: transparent;
}

.scroll-bottom-button {
  horizontal-align: right;
  margin: $spacing-l $spacing-m;
}
</style>
