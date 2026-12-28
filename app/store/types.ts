// Copyright (C) IITC-CE - GPL-3.0 with Store Exception - see LICENSE and COPYING.STORE

// Vuex types payloads, getters and results as `any`. Here they come from the modules, so a
// misspelled action or a wrong payload does not compile.
// Not covered: the context inside a module, mapActions and the other map helpers.

import type { ActionContext, Store } from 'vuex';
import type { debug, DebugState } from './modules/debug';
import type { manager, ManagerState } from './modules/manager';
import type { map, MapState } from './modules/map';
import type { navigation, NavigationState } from './modules/navigation';
import type { settings, SettingsState } from './modules/settings';
import type { ui, UiState } from './modules/ui';

export interface RootState {
  ui: UiState;
  navigation: NavigationState;
  map: MapState;
  debug: DebugState;
  manager: ManagerState;
  settings: SettingsState;
}

interface Modules {
  ui: typeof ui;
  navigation: typeof navigation;
  map: typeof map;
  debug: typeof debug;
  manager: typeof manager;
  settings: typeof settings;
}

// A method type: under strictFunctionTypes a plain function type would reject a handler that
// narrows the payload
type Handler<Target> = { handle(target: Target, payload: unknown): unknown }['handle'];

/** For `satisfies` on a module. The payload is `unknown`, so each handler has to state its type */
export interface StoreModule<State> {
  namespaced: true;
  state: () => State;
  getters?: Record<string, Handler<State>>;
  mutations?: Record<string, Handler<State>>;
  actions?: Record<string, Handler<ActionContext<State, RootState>>>;
}

type HandlerKind = 'getters' | 'mutations' | 'actions';

// { 'ui/setProgress': the handler, ... }
type Namespaced<Kind extends HandlerKind> = {
  [
    Path in {
      [Name in keyof Modules]: Modules[Name] extends Record<Kind, infer Handlers>
        ? `${Name}/${keyof Handlers & string}`
        : never;
    }[keyof Modules]
  ]: Path extends `${infer Name extends keyof Modules}/${infer Key}`
    ? Modules[Name] extends Record<Kind, infer Handlers>
      ? Handlers[Key & keyof Handlers]
      : never
    : never;
};

export type RootActions = Namespaced<'actions'>;
export type RootMutations = Namespaced<'mutations'>;

// The arguments after the context: none, or the payload
type Payload<H> = H extends (target: never, ...rest: infer Rest) => unknown ? Rest : never;
type Result<H> = H extends (...args: never) => infer R ? R : never;

export type RootGetters = {
  readonly [Path in keyof Namespaced<'getters'>]: Result<Namespaced<'getters'>[Path]>;
};

/** An action as `subscribeAction` reports it; checking `type` narrows the payload */
export type RootAction = {
  [Path in keyof RootActions]: { type: Path; payload: Payload<RootActions[Path]>[0] };
}[keyof RootActions];

type ActionSubscriber = (action: RootAction, state: RootState) => unknown;

export interface AppStore extends Omit<
  Store<RootState>,
  'getters' | 'dispatch' | 'commit' | 'subscribeAction'
> {
  readonly getters: RootGetters;
  dispatch<Path extends keyof RootActions>(
    type: Path,
    ...payload: Payload<RootActions[Path]>
  ): Promise<Awaited<Result<RootActions[Path]>>>;
  commit<Path extends keyof RootMutations>(
    type: Path,
    ...payload: Payload<RootMutations[Path]>
  ): void;
  subscribeAction(
    subscriber: ActionSubscriber | { before?: ActionSubscriber; after?: ActionSubscriber }
  ): () => void;
}
