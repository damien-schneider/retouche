import { useSyncExternalStore } from "react";

/** A value that lives outside React, for as long as its page. */
export interface Store<Value> {
  get: () => Value;
  set: (next: Value) => void;
  subscribe: (tell: () => void) => () => void;
}

export function storeOf<Value>(first: Value): Store<Value> {
  let value = first;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set: (next) => {
      if (Object.is(next, value)) {
        return;
      }
      value = next;
      for (const tell of listeners) {
        tell();
      }
    },
    subscribe: (tell) => {
      listeners.add(tell);
      return () => {
        listeners.delete(tell);
      };
    },
  };
}

export function useStore<Value>({ get, subscribe }: Store<Value>): Value {
  return useSyncExternalStore(subscribe, get);
}
