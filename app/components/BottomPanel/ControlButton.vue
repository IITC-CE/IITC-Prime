// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

<template>
  <AppButton
    variant="plain"
    icon
    class="ms app-control-button"
    :class="{ 'app-control-button--active': active }"
    :isUserInteractionEnabled="visible"
    :text="text"
    @loaded="onLoaded"
    @tap="$emit('tap')"
  />
</template>

<script lang="ts">
import { CoreTypes } from '@nativescript/core';
import AppButton from '@/components/base/AppButton.vue';

export default {
  name: 'ControlButton',

  components: { AppButton },

  emits: ['tap'],

  props: {
    text: { type: String, required: true },
    visible: { type: Boolean, default: true },
    active: { type: Boolean, default: false },
    loading: { type: Boolean, default: false },
  },

  data() {
    return {
      _nativeView: null,
      _blinking: false,
      _blinkAnimation: null,
    };
  },

  watch: {
    visible(newValue) {
      this._animate(newValue, true);
    },

    loading(newValue) {
      if (newValue) {
        this._startBlink();
      } else {
        this._stopBlink();
      }
    },
  },

  methods: {
    onLoaded(args) {
      this._nativeView = args.object;
      this._animate(this.visible, false);
      if (this.loading) {
        this._startBlink();
      }
    },

    /**
     * Pulse opacity while a background action is in progress
     */
    _startBlink() {
      if (!this._nativeView || this._blinking) return;
      this._blinking = true;
      this._blinkStep(0.3);
    },

    _blinkStep(target) {
      if (!this._blinking || !this._nativeView) return;
      this._blinkAnimation = this._nativeView.animate({
        opacity: target,
        duration: 500,
        curve: CoreTypes.AnimationCurve.easeInOut,
      });
      // cancel() rejects the promise; ignore
      this._blinkAnimation.then(() => this._blinkStep(target === 0.3 ? 1 : 0.3)).catch(() => {});
    },

    _stopBlink() {
      this._blinking = false;
      if (this._blinkAnimation) {
        this._blinkAnimation.cancel();
        this._blinkAnimation = null;
      }
      if (this._nativeView) {
        this._nativeView.opacity = this.visible ? 1 : 0.2;
      }
    },

    _animate(visible, animated) {
      if (!this._nativeView) return;

      const opacity = visible ? 1 : 0.2;
      const scale = visible ? 1 : 0.8;

      if (!animated) {
        this._nativeView.opacity = opacity;
        this._nativeView.scaleX = scale;
        this._nativeView.scaleY = scale;
        return;
      }

      this._nativeView.animate({
        opacity,
        scale: { x: scale, y: scale },
        duration: 200,
        curve: CoreTypes.AnimationCurve.easeOut,
      });
    },
  },

  beforeUnmount() {
    this._stopBlink();
    this._nativeView = null;
  },
};
</script>

<style scoped lang="scss">
@use 'sass:color';
@use '@/variables' as *;

.app-control-button {
  width: 42;
  min-width: 42;
  max-width: 42;
  height: 42;
  margin: 0 5;
  padding: 0;
  border-radius: 10;
  color: rgba(255, 255, 255, 0.7);
  background-color: transparent;
  ripple-color: $ripple;
  horizontal-align: center;
  vertical-align: center;

  &--active {
    background-color: $surface-container;
  }
}

// iOS has no ripple: the same color lights the background up while pressed
.ns-ios .app-control-button:highlighted {
  background-color: $ripple;
}

.ns-ios .app-control-button--active:highlighted {
  background-color: color.mix(rgba($ripple, 1), $surface-container, color.alpha($ripple) * 100%);
}
</style>
