import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

export type Store<T> = {
  get: () => T;
  set: (next: T | ((prev: T) => T)) => void;
  subscribe: (listener: () => void) => () => void;
  /** Resolves once the saved value has been read from the phone. */
  ready: Promise<void>;
};

export function createStore<T>(initial: T, persistKey?: string): Store<T> {
  let value = initial;
  let touched = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();
  const notify = () => listeners.forEach((l) => l());

  const ready = persistKey
    ? AsyncStorage.getItem(persistKey)
        .then((raw) => {
          if (raw === null || touched) return;
          const saved = JSON.parse(raw);
          // Settings objects gain fields over time, so defaults fill the gaps.
          value = Array.isArray(initial) ? saved : { ...initial, ...saved };
          notify();
        })
        .catch((e) => console.warn(`Could not read ${persistKey}`, e))
    : Promise.resolve();

  return {
    get: () => value,
    set: (next) => {
      const updated = typeof next === 'function' ? (next as (prev: T) => T)(value) : next;
      if (Object.is(updated, value)) return;
      value = updated;
      touched = true;
      notify();
      if (!persistKey) return;
      clearTimeout(timer);
      timer = setTimeout(() => {
        AsyncStorage.setItem(persistKey, JSON.stringify(value)).catch((e) => console.warn(`Could not save ${persistKey}`, e));
      }, 250);
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    ready,
  };
}

export function useStore<T>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.get, store.get);
}
