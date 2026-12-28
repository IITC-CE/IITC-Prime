// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

import type { fonticon } from '@nativescript-community/fonticon';
import type { l } from '@nativescript-community/l';
import type { AppStore } from '../app/store/types';

declare module '@vue/runtime-core' {
  interface ComponentCustomProperties {
    $store: AppStore;
    $L: typeof l;
    $filters: { fonticon: typeof fonticon };
  }
}
