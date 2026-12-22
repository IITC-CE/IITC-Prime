// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

<template>
  <Image :src="currentSrc" :class="iconClass" stretch="aspectFit" loadMode="async" />
</template>

<script lang="ts">
import { getIcon, loadIcon } from '@/utils/icon-cache';

const PLACEHOLDER = '~/assets/icons/userscript-no-icon.png';

export default {
  name: 'PluginIcon',

  props: {
    // URL, data URI or app path
    src: {
      type: String,
      default: null,
    },
    iconClass: {
      type: String,
      default: '',
    },
  },

  data() {
    return { currentSrc: PLACEHOLDER };
  },

  watch: {
    src: {
      handler(src) {
        this.load(src);
      },
      immediate: true,
    },
  },

  methods: {
    async load(src) {
      if (!src) {
        this.currentSrc = PLACEHOLDER;
        return;
      }
      const known = getIcon(src);
      if (known !== undefined) {
        this.currentSrc = known ?? PLACEHOLDER;
        return;
      }
      this.currentSrc = PLACEHOLDER;
      const file = await loadIcon(src);
      // A reused row may show another plugin by now
      if (this.src === src) this.currentSrc = file ?? PLACEHOLDER;
    },
  },
};
</script>
