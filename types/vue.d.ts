// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

import type { fonticon } from '@nativescript-community/fonticon';
import type { l } from '@nativescript-community/l';
import type { Store } from 'vuex';

declare module '@vue/runtime-core' {
  interface ComponentCustomProperties {
    $store: Store<any>;
    $L: typeof l;
    $filters: { fonticon: typeof fonticon };
  }
}
