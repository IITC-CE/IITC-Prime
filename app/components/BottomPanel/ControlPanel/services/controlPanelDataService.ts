// Copyright (C) 2025-2026 IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

import { l } from '@nativescript-community/l';
import { DEFAULT_PANES } from '@/store/modules/navigation';

const CHAT_PANES = 3;
const OPTIONS_PANE = 'options';
// Unlike the blocks, these rows end without a gap: the list would run into the map state bar
const ROWS_WITHOUT_GAP = ['navigation-item', 'switch-single'];

export class ControlPanelDataService {
  static generateListData(activeButton, store) {
    const data = this.getItems(activeButton, store);
    if (ROWS_WITHOUT_GAP.includes(data[data.length - 1]?.type)) {
      data.push({ type: 'list-end', id: 'list-end' });
    }
    return data;
  }

  static getItems(activeButton, store) {
    switch (activeButton) {
      case 'quick':
      case null:
        return this.getQuickAccessData(store);
      case 'layers':
        return this.getLayersData(store);
      case 'search':
        return this.getSearchData(store);
      default:
        return this.getQuickAccessData(store);
    }
  }

  static getQuickAccessData(store) {
    const data = [
      {
        type: 'action-buttons-group',
        id: 'action-buttons',
        buttons: [
          { id: 'settings', icon: 'ms-settings', text: l('nav.settings') },
          { id: 'plugins', icon: 'ms-extension', text: l('nav.plugins') },
          { id: 'debug', icon: 'ms-terminal', text: l('nav.debug') },
          { id: 'reload', icon: 'ms-refresh', text: l('nav.reload_iitc') },
        ],
      },
    ];

    // Wait for boot: IITC adds no pane for the chats, and plugin rows shown earlier would jump
    if (!store.state.ui.isIitcLoaded) return data;

    const toItem = pane => ({ id: pane.name, icon: pane.icon, text: l(pane.label) });
    const panes = store.state.navigation.panes;
    data.push({
      type: 'navigation-segments',
      id: 'navigation-segments',
      segments: panes.slice(0, CHAT_PANES).map(toItem),
    });

    const pluginItems = panes
      .slice(DEFAULT_PANES.length)
      .map(toItem)
      .sort(
        (a, b) => (b.id === OPTIONS_PANE) - (a.id === OPTIONS_PANE) || a.text.localeCompare(b.text)
      );
    pluginItems.forEach((item, index) => {
      data.push({
        type: 'navigation-item',
        ...item,
        isFirst: index === 0,
        isLast: index === pluginItems.length - 1,
      });
    });

    return data;
  }

  static getLayersData(store) {
    const data = [];

    // Add select fields group if there are highlighters or base layers
    const highlightersList = store.state.map.highlightersList;
    const baseLayersList = store.state.map.baseLayersList;
    const baseLayerSelected = store.state.map.baseLayerSelected;
    const baseLayerSelectedIndex = baseLayersList
      ? baseLayersList.findIndex(l => l.layerId === baseLayerSelected)
      : -1;

    if (
      (highlightersList && highlightersList.length > 0) ||
      (baseLayersList && baseLayersList.length > 0)
    ) {
      data.push({
        type: 'select-fields-group',
        id: 'select-fields',
        fields: [
          {
            type: 'highlighter',
            label: l('layers.highlighter'),
            items: highlightersList,
            selectedValue: store.state.map.highlighterSelected,
            visible: highlightersList && highlightersList.length > 0,
          },
          {
            type: 'base-layer',
            label: l('layers.base_layer'),
            items: baseLayersList,
            selectedIndex: baseLayerSelectedIndex,
            visible: baseLayersList && baseLayersList.length > 0,
          },
        ],
      });
    }

    // Add portal icons group (first 9 overlay layers)
    const overlayLayers = store.state.map.overlayLayers;
    if (overlayLayers && overlayLayers.length > 0) {
      data.push({
        type: 'portal-icons-group',
        id: 'portal-icons',
        portals: overlayLayers.slice(0, 9).map((layer, index) => ({
          layerId: layer.layerId,
          index,
        })),
      });

      // Add switch items for remaining layers
      const switchItems = this.generateSwitchItems(overlayLayers);
      data.push(...switchItems);
    }

    return data;
  }

  static getSearchData(store) {
    // Search view is currently empty
    return [];
  }

  static generateSwitchItems(overlayLayers) {
    // Read only static props (layerId, name) - NOT active.
    // active is read directly from the store in templates so that
    // SET_OVERLAY_LAYER_PROPERTY does not invalidate currentListItems
    // and trigger a full list rebind.
    const filteredLayers = overlayLayers
      .map((layer, index) => ({ layerId: layer.layerId, name: layer.name, index }))
      .filter(layer => layer.index > 8);

    const items = [];

    // First 4 items as pairs (2 per row)
    const pairedItems = filteredLayers.slice(0, 4);
    const totalPairs = Math.ceil(pairedItems.length / 2);

    for (let i = 0; i < pairedItems.length; i += 2) {
      const pair = pairedItems.slice(i, i + 2);
      const pairIndex = i / 2;

      if (pair.length === 2) {
        items.push({
          type: 'switch-pair',
          id: `switch-pair-${pairIndex}`,
          items: pair.map((item, idx) => ({
            layerId: item.layerId,
            name: item.name,
            index: item.index,
            isTopLeft: pairIndex === 0 && idx === 0,
            isTopRight: pairIndex === 0 && idx === 1,
            isBottomLeft: pairIndex === totalPairs - 1 && idx === 0,
            isBottomRight: pairIndex === totalPairs - 1 && idx === 1,
          })),
          isFirst: pairIndex === 0,
          isLast: pairIndex === totalPairs - 1,
        });
      } else if (pair.length === 1) {
        items.push({
          type: 'switch-single',
          id: `switch-single-${pair[0].index}`,
          item: { layerId: pair[0].layerId, name: pair[0].name, index: pair[0].index },
        });
      }
    }

    // Remaining items as single switches
    const singleItems = filteredLayers.slice(4);
    singleItems.forEach((item, index) => {
      items.push({
        type: 'switch-single',
        id: `switch-single-${item.index}`,
        item: { layerId: item.layerId, name: item.name, index: item.index },
        isFirst: index === 0,
        isLast: index === singleItems.length - 1,
      });
    });

    return items;
  }
}
