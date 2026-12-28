// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

<template>
  <progress
    :class="{ progress: true, opacity: progress >= 100 }"
    :value="progress"
    maxValue="100"
  ></progress>
</template>

<script lang="ts">
export default {
  data() {
    return {
      progress: this.$store.state.ui.progress,
    };
  },
  async created() {
    this.store_unsubscribe = this.$store.subscribeAction({
      after: async (action, state) => {
        switch (action.type) {
          case 'ui/setProgress':
            this.progress = action.payload;
            break;
        }
      },
    });
  },
  beforeUnmount() {
    this.store_unsubscribe();
  },
};
</script>

<style scoped lang="scss">
@use '../variables' as *;

@keyframes progress-animation {
  from {
    opacity: 1;
  }
  to {
    opacity: 0;
  }
}

.opacity {
  animation-name: progress-animation;
  animation-duration: 2s;
  animation-fill-mode: forwards;
}

.progress {
  color: $surface;
  height: 4;
}
</style>
