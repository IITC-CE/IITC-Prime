// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

// The package points "typings" at a file it does not ship
declare module 'nativescript-compass' {
  export * from 'nativescript-compass/nativescript-compass.common';
  export { Compass } from 'nativescript-compass/nativescript-compass.android';
}
