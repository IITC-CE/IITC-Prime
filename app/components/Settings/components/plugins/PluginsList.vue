// Copyright (C) 2025-2026 IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

<template>
  <CollectionView
    ref="collectionView"
    row="1"
    class="plugins-list"
    :items="combinedItems"
    :itemTemplateSelector="templateSelector"
    :style="{ paddingTop: topPadding, paddingBottom: bottomPadding }"
    iosOverflowSafeArea="true"
    @loaded="onLoaded"
  >
    <!-- Template for section headers -->
    <template #section-header="{ item }">
      <Label
        :text="item.title"
        class="section-header"
        :class="{ 'section-header--first': item.isFirst }"
        once="true"
      />
    </template>

    <template #plugin="{ item }">
      <GridLayout
        class="list-item plugin-item"
        :class="{ 'list-item--first': item.isFirst, 'list-item--last': item.isLast }"
        columns="auto, *, auto"
        :rows="String(rowHeight)"
        :height="rowHeight"
        width="100%"
        v-on="rowListeners"
        @tap="onRowTap($event, item)"
        @contextMenu="onContextMenu($event, item)"
      >
        <GridLayout col="0" class="plugin-icon-wrapper">
          <PluginIcon :src="getPluginIcon(item)" icon-class="plugin-icon" />
          <Label
            v-if="item.user || item.override"
            class="plugin-badge"
            :class="item.override ? 'plugin-badge--override' : 'plugin-badge--user'"
          />
        </GridLayout>
        <!-- Plugin info -->
        <StackLayout col="1" class="plugin-info">
          <Label :text="getPluginName(item)" class="list-item-title plugin-name" once="true" />
          <!-- An empty iOS label still measures a line once it had text in a reused row -->
          <Label
            :text="getPluginDescription(item)"
            :visibility="item.description ? 'visible' : 'collapse'"
            class="list-item-subtitle plugin-description"
            once="true"
          />
        </StackLayout>
        <!-- Toggle switch (non-interactive visual; tap handled by wrapper) -->
        <GridLayout id="switch-area" col="2" @tap="onSwitchTap(item)">
          <AppSwitch
            class="switch"
            :checked="item.status === 'on'"
            :isEnabled="!item.isCore"
            isUserInteractionEnabled="false"
          />
        </GridLayout>
        <ContentView
          v-if="isIOS"
          col="1"
          colSpan="2"
          class="list-separator"
          :visibility="item.isLast ? 'collapse' : 'visible'"
        />
      </GridLayout>
    </template>

    <template #plugin-detailed="{ item }">
      <GridLayout class="plugin-card-cell" :height="detailedHeight + cardGap">
        <GridLayout
          class="list-item list-item--first list-item--last plugin-card"
          columns="auto, *, auto"
          :rows="`${headerHeight}, *`"
          :height="detailedHeight"
          v-on="rowListeners"
          @tap="onRowTap($event, item)"
          @contextMenu="onContextMenu($event, item)"
        >
          <GridLayout col="0" class="plugin-icon-wrapper">
            <PluginIcon :src="getPluginIcon(item)" icon-class="plugin-icon" />
            <Label
              v-if="item.user || item.override"
              class="plugin-badge"
              :class="item.override ? 'plugin-badge--override' : 'plugin-badge--user'"
            />
          </GridLayout>
          <StackLayout col="1" class="plugin-info">
            <Label :text="getPluginName(item)" class="list-item-title plugin-name" />
            <Label
              :text="item.category || $L('plugin_info.default_category')"
              class="plugin-category"
            />
          </StackLayout>
          <GridLayout id="switch-area" col="2" @tap="onSwitchTap(item)">
            <AppSwitch
              class="switch"
              :checked="item.status === 'on'"
              isUserInteractionEnabled="false"
            />
          </GridLayout>
          <Label
            row="1"
            colSpan="3"
            :text="getPluginDescription(item)"
            class="list-item-subtitle plugin-card-description"
            textWrap="true"
            maxLines="3"
          />
        </GridLayout>
      </GridLayout>
    </template>
  </CollectionView>
</template>

<script>
import { isIOS, Utils } from '@nativescript/core';
import PluginIcon from './PluginIcon.vue';
import AppSwitch from '@/components/base/AppSwitch.vue';
import { enableListEdgeToEdge, pressFeedback, textScaleExtraHeight } from '@/utils/platform/ui';
import { contextMenu } from '@/utils/platform/context-menu';
import { shareContent } from '@/utils/platform/system';

// A two-line row as the platform draws it: Material 3 and iOS 26 give 72, earlier iOS 60
const ROW_HEIGHT = isIOS && Utils.SDK_VERSION < 26 ? 60 : 72;
// Card: the header and three lines of the description
const DETAILED_HEIGHT = isIOS ? (Utils.SDK_VERSION < 26 ? 122 : 132) : 136;
const CARD_HEADER_HEIGHT = 42;
const CARD_GAP = 8;
// Match the min-height of .section-header and .section-header--first
const HEADER_HEIGHT = 56;
const FIRST_HEADER_HEIGHT = 40;

// Grown for the system font size. Font sizes of the lines: title 16, description 14, category 12,
// section header 14
const textHeights = () => ({
  sectionHeaderExtra: textScaleExtraHeight(14),
  rowHeight: ROW_HEIGHT + textScaleExtraHeight(16, 14),
  headerHeight: CARD_HEADER_HEIGHT + textScaleExtraHeight(16, 12),
  detailedHeight: DETAILED_HEIGHT + textScaleExtraHeight(16, 12, 14, 14, 14),
});

export default {
  name: 'PluginsList',

  components: {
    AppSwitch,
    PluginIcon,
  },

  props: {
    // Array of plugins to display
    plugins: {
      type: Array,
      required: true,
    },
    // Whether to show enabled plugins first in separate section
    showEnabledFirst: {
      type: Boolean,
      default: false,
    },
    // IITC core script object (shown first in Enabled section when in All category)
    iitcCore: {
      type: Object,
      default: null,
    },
    // Optional section title
    title: {
      type: String,
      default: null,
    },
    bottomPadding: {
      type: Number,
      default: 0,
    },
    // Android: inside the list, so the rows start below a gap yet scroll up to the bar
    topPadding: {
      type: Number,
      default: 0,
    },
    // Search results: cards with the category and the description
    detailed: {
      type: Boolean,
      default: false,
    },
    // iOS: nothing above the list on the page, so it extends under the navigation bar too
    underNavigationBar: {
      type: Boolean,
      default: false,
    },
  },

  data() {
    return { isIOS, cardGap: CARD_GAP, ...textHeights() };
  },

  computed: {
    rowListeners() {
      return { ...(isIOS ? { touch: this.onRowTouch } : pressFeedback), ...contextMenu };
    },

    // Combine all data into single array with different item types
    combinedItems() {
      const items = [];

      if (this.showEnabledFirst) {
        // Get enabled plugins
        const enabledPlugins = this.plugins
          .filter(p => p.status === 'on')
          .sort((a, b) => this.getPluginName(a).localeCompare(this.getPluginName(b)));

        // Enabled section always visible when core is present or there are enabled plugins
        if (this.iitcCore || enabledPlugins.length > 0) {
          items.push({
            type: 'section-header',
            title: 'Enabled',
            isFirst: true,
          });

          // Core is always first in the Enabled section
          if (this.iitcCore) {
            items.push({
              ...this.iitcCore,
              type: 'plugin',
              sectionId: 'enabled',
              isCore: true,
              status: 'on',
              isFirst: true,
              isLast: enabledPlugins.length === 0,
            });
          }

          items.push(
            ...enabledPlugins.map((plugin, index) => ({
              ...plugin,
              type: 'plugin',
              sectionId: 'enabled',
              isFirst: !this.iitcCore && index === 0,
              isLast: index === enabledPlugins.length - 1,
            }))
          );
        }

        // Add all plugins section header
        items.push({
          type: 'section-header',
          title: 'All plugins',
          isFirst: items.length === 0,
        });
      }

      // Add all plugins (sorted), including already-enabled ones
      const sortedPlugins = [...this.plugins].sort((a, b) =>
        this.getPluginName(a).localeCompare(this.getPluginName(b))
      );

      items.push(
        ...sortedPlugins.map((plugin, index) => ({
          ...plugin,
          type: 'plugin',
          sectionId: 'all',
          isFirst: index === 0,
          isLast: index === sortedPlugins.length - 1,
        }))
      );

      return items;
    },
  },

  watch: {
    underNavigationBar() {
      this.updateIosContentInset();
    },
  },

  methods: {
    templateSelector(item) {
      if (item.type === 'section-header') return 'section-header';
      return this.detailed ? 'plugin-detailed' : 'plugin';
    },

    getPluginName(plugin) {
      return plugin.name || 'Unknown Plugin';
    },

    getPluginDescription(plugin) {
      return plugin.description || '';
    },

    getPluginIcon(plugin) {
      return plugin.icon64 || plugin.icon || null;
    },

    // The switch and the actions of the plugin sheet
    onContextMenu(args, item) {
      const name = this.getPluginName(item);
      const on = item.status === 'on';
      const share = url => () => shareContent(url, 'url', name);
      args.title = name;
      args.actions = [
        !item.isCore && {
          title: this.$L(on ? 'plugins.menu.disable' : 'plugins.menu.enable'),
          icon: on ? 'xmark.circle' : 'checkmark.circle',
          onSelect: () => this.onSwitchTap(item),
        },
        item.homepageURL && {
          title: this.$L('plugin_info.open_homepage'),
          icon: 'safari',
          onSelect: () => Utils.openUrl(item.homepageURL),
        },
        item.issueTracker && {
          title: this.$L('plugin_info.open_issue_tracker'),
          icon: 'ladybug',
          onSelect: () => Utils.openUrl(item.issueTracker),
        },
        item.downloadURL && {
          title: this.$L('plugin_info.share_download'),
          icon: 'square.and.arrow.up',
          onSelect: share(item.downloadURL),
        },
        item.updateURL && {
          title: this.$L('plugin_info.share_update'),
          icon: 'square.and.arrow.up',
          onSelect: share(item.updateURL),
        },
        (item.user || item.override) && {
          title: this.$L(
            item.override ? 'plugin_info.remove_override' : 'plugin_info.delete_plugin'
          ),
          icon: item.override ? 'arrow.uturn.backward' : 'trash',
          destructive: true,
          onSelect: () => this.$emit('delete', item),
        },
      ].filter(Boolean);
    },

    onLoaded(args) {
      this.collectionViewRef = args.object;
      enableListEdgeToEdge(args.object);
      // A new system font size recreates the activity and loads the list again, while this
      // component lives on
      Object.assign(this, textHeights());

      if (isIOS) {
        // Without a known height the iOS list lays out every row up front to measure it,
        // which stalls the page for a full list.
        args.object.setTemplateRowHeight('plugin', ROW_HEIGHT);
        args.object.setTemplateRowHeight('plugin-detailed', DETAILED_HEIGHT + CARD_GAP);
        this.updateIosContentInset();
        args.object.ios.keyboardDismissMode = 1; // UIScrollViewKeyboardDismissModeOnDrag
      }
    },

    updateIosContentInset() {
      const collectionView = this.collectionViewRef?.ios;
      if (!isIOS || !collectionView) return;
      // CollectionView maps paddingBottom -> contentInset.bottom; disable UIKit auto-adding
      // safe-area inset on top of our manual paddingBottom to avoid double-counting.
      // Under the navigation bar UIKit's inset is the only one keeping the first rows visible.
      collectionView.contentInsetAdjustmentBehavior = this.underNavigationBar
        ? UIScrollViewContentInsetAdjustmentBehavior.Always
        : UIScrollViewContentInsetAdjustmentBehavior.Never;
    },

    async onSwitchTap(item) {
      if (item.isCore) return;

      if (!this.showEnabledFirst) {
        this.$emit('toggle', item);
        return;
      }

      const scrollBefore = this.collectionViewRef?.scrollOffset ?? 0;
      const enabledBefore = this.combinedItems.filter(i => i.sectionId === 'enabled').length;

      this.$emit('toggle', item);

      await this.$nextTick();

      const enabledAfter = this.combinedItems.filter(i => i.sectionId === 'enabled').length;
      const itemsDelta = enabledAfter - enabledBefore;
      if (itemsDelta === 0 || !this.collectionViewRef) return;

      const ITEM_H = this.rowHeight;
      const HEADER_H = HEADER_HEIGHT + this.sectionHeaderExtra;

      // A new first header pushes down a header that grows to full height: a full header in all
      let heightDelta = itemsDelta * ITEM_H;
      if (enabledBefore === 0 && itemsDelta > 0) heightDelta += HEADER_H;
      if (enabledAfter === 0 && itemsDelta < 0) heightDelta -= HEADER_H;

      // only compensate when the Enabled section items are fully above the viewport
      const enabledSectionEndY =
        enabledBefore > 0
          ? FIRST_HEADER_HEIGHT + this.sectionHeaderExtra + enabledBefore * ITEM_H
          : 0;
      if (scrollBefore <= enabledSectionEndY) return;

      if (isIOS) {
        this.collectionViewRef.ios.contentOffset = {
          x: 0,
          y: Math.max(0, scrollBefore + heightDelta),
        };
      } else {
        // scrollToOffset calls RecyclerView.scrollBy() which takes pixels, not dp
        this.collectionViewRef.scrollToOffset(Utils.layout.toDevicePixels(heightDelta));
      }
    },

    // In a card the switch area covers only the header
    isOnSwitch(args) {
      const row = args.object;
      const area = row.getViewById('switch-area');
      const { height } = area.getActualSize();
      const inside = (x, y, origin) => x >= origin.x && y >= origin.y && y <= origin.y + height;
      if (isIOS) return inside(args.getX(), args.getY(), area.getLocationRelativeTo(row));
      // Android hands the row the switch area's tap in the area's coordinates
      const x = Utils.layout.toDeviceIndependentPixels(args.android.getRawX());
      const y = Utils.layout.toDeviceIndependentPixels(args.android.getRawY());
      return inside(x, y, area.getLocationOnScreen());
    },

    // The switch area handles its own taps
    onRowTap(args, item) {
      if (!this.isOnSwitch(args)) this.onPluginTap(item);
    },

    // iOS: the row is not highlighted for the switch, as in system settings
    onRowTouch(args) {
      if (args.action === 'down') this.touchOnSwitch = this.isOnSwitch(args);
      if (!this.touchOnSwitch) pressFeedback.touch(args);
    },

    onPluginTap(item) {
      this.$emit('info', item);
    },
  },
};
</script>

<style scoped lang="scss">
@use '@/variables' as *;

.plugins-list {
  width: 100%;
}

// Right below the categories, which have padding of their own: 16 less from the top than
// .section-header
.section-header.section-header--first {
  min-height: 40;
  padding-top: 12;

  @include ios-before-26 {
    padding-top: 18;
  }
}

.plugin-item {
  padding: 0 $spacing-m;
  vertical-align: center;
}

.plugin-icon-wrapper {
  width: 34;
  height: 34;
  margin-right: $spacing-m;
  vertical-align: center;
}

.plugin-icon {
  width: 32;
  height: 32;
  horizontal-align: left;
  vertical-align: top;
}

.plugin-badge {
  width: 10;
  height: 10;
  border-radius: 5;
  horizontal-align: right;
  vertical-align: bottom;

  &--user {
    background-color: $plugin-user;
  }

  &--override {
    background-color: $state-warning;
  }
}

// Centred labels sit low: more room above the capitals than below the baseline.
// A margin instead would clip the category in the card header
.plugin-info {
  vertical-align: center;
  margin-right: $spacing-m;
  transform: translateY(-1.5);
}

.plugin-name {
  font-weight: 500;
}

.plugin-description {
  margin-top: $spacing-xxs;
}

.switch {
  vertical-align: center;
}

.plugin-card-cell {
  padding-bottom: 8; // CARD_GAP
}

.plugin-card {
  padding: 12 $spacing-m;
}

// 12 from the icon to the text, as from the card top; the wrapper is 2 wider for the badge
.plugin-card .plugin-icon-wrapper {
  width: 42;
  height: 42;
  margin-right: 10;
}

.plugin-card .plugin-icon {
  width: 40;
  height: 40;
}

.plugin-category {
  color: $on-surface-variant;
  font-size: $font-size-small;
  margin-top: $spacing-xxs;
}

.plugin-card-description {
  margin-top: $spacing-s;
  vertical-align: top;
}
</style>
