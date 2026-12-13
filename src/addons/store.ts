import { useSyncExternalStore } from "react";

/**
 * A small value shared between the HUD and the 3D scene, which are two
 * React renderers that can't share state or context, and readable from a
 * frame loop without re-rendering anything.
 */
export interface Store<T> {
  get(): T;
  set(next: T | ((previous: T) => T)): void;
  subscribe(listener: () => void): () => void;
}

export function createStore<T>(initial: T): Store<T> {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next) {
      const resolved = typeof next === "function" ? (next as (previous: T) => T)(value) : next;
      if (Object.is(resolved, value)) return;
      value = resolved;
      for (const listener of [...listeners]) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export function useStore<T>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}

/**
 * One field of a store, re-rendering only when that field changes. For a
 * component high up (App itself): a chord changing on a guitar, or a ride's
 * speed five times a second, would otherwise re-render the whole page.
 * `select` must return a primitive (compared with Object.is).
 */
export function useStoreField<T, S extends string | number | boolean | null | undefined>(store: Store<T>, select: (value: T) => S): S {
  const read = () => select(store.get());
  return useSyncExternalStore(store.subscribe, read, read);
}
