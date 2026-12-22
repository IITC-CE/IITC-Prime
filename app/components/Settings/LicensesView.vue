// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

<template>
  <SettingsBase :title="$L('licenses.title')" use-scroll="false" v-slot="{ bottomPadding }">
    <GridLayout rows="*" class="licenses-list-container" :style="containerStyle">
      <ListView
        row="0"
        :items="licenses"
        :style="{ paddingTop: listTopPadding, paddingBottom: bottomPadding }"
        class="licenses-list"
        separatorColor="transparent"
        @loaded="onLoaded"
        @itemLoading="disableListItemHighlight"
      >
        <template #default="{ item }">
          <GridLayout
            class="list-item list-item--big license-item"
            :class="{ 'list-item--first': item.isFirst, 'list-item--last': item.isLast }"
            columns="*"
            rows="auto, auto"
            v-on="pressFeedback"
            @tap="onItemTap(item)"
          >
            <Label
              :text="item.moduleName"
              class="list-item-title license-name"
              textWrap="true"
              row="0"
            />
            <Label
              v-if="item.moduleUrl"
              :text="item.moduleUrl"
              class="list-item-subtitle license-url"
              row="1"
            />
            <ContentView
              v-if="isIOS"
              rowSpan="2"
              class="list-separator license-separator"
              :visibility="item.isLast ? 'collapse' : 'visible'"
            />
          </GridLayout>
        </template>
      </ListView>
    </GridLayout>
  </SettingsBase>
</template>

<script lang="ts">
import { markRaw } from 'vue';
import { isAndroid, isIOS } from '@nativescript/core';
import SettingsBase from './SettingsBase.vue';
import { openUrl } from '@nativescript/core/utils';
import {
  enableListEdgeToEdge,
  disableListItemHighlight,
  hideListSeparators,
  pressFeedback,
} from '@/utils/platform/ui';

export default {
  name: 'LicensesView',

  components: {
    SettingsBase: markRaw(SettingsBase),
  },

  data() {
    return {
      licenses: [],
      isIOS,
      pressFeedback,
      // Android: the gap is list padding, so rows scroll up to the app bar; the iOS list ignores it
      containerStyle: isAndroid ? {} : { paddingTop: 24 },
      listTopPadding: isAndroid ? 24 : 0,
    };
  },

  created() {
    this.loadLicenses();
  },

  methods: {
    onLoaded(args) {
      enableListEdgeToEdge(args.object);
      hideListSeparators(args);
    },

    disableListItemHighlight,

    loadLicenses() {
      let licensesData;
      try {
        const module = require('~/licenses.json');
        licensesData = module.default || module;
      } catch (err) {
        licensesData = { dependencies: [] };
      }

      // Combine manual licenses with auto-generated native dependencies
      const items = [
        { moduleName: 'NativeScript', moduleUrl: 'https://nativescript.org' },
        { moduleName: 'Vue.js', moduleUrl: 'https://vuejs.org' },
        {
          moduleName: 'IITC-CE',
          moduleUrl: 'https://github.com/IITC-CE/ingress-intel-total-conversion',
        },
        {
          moduleName: 'lib-iitc-manager',
          moduleUrl: 'https://github.com/IITC-CE/lib-iitc-manager',
        },
        {
          moduleName: 'Material Symbols',
          moduleUrl: 'https://github.com/google/material-design-icons',
        },
        ...(licensesData.dependencies || []),
      ];

      this.licenses = items.map((item, index) => ({
        ...item,
        isFirst: index === 0,
        isLast: index === items.length - 1,
      }));
    },

    onItemTap(item) {
      if (item.moduleUrl) openUrl(item.moduleUrl);
    },
  },
};
</script>

<style scoped lang="scss">
@use '@/variables' as *;

.licenses-list {
  width: 100%;
}

.license-item {
  padding: $spacing-m;
}

// The line lies on the row edge, below the padding
.license-separator {
  margin-bottom: -$spacing-m;
}

.license-name {
  font-weight: 500;
}

.license-url {
  margin-top: $spacing-xxs;
}
</style>
