// local state only. a blocked or full store (private mode, a strict browser) must never stop a kid
// playing: reads fall back to nothing, writes report whether they stuck, so the screen can say "not
// saving" instead of pretending.

/** the parts of localStorage this needs, so the rules can be tested without a browser */
export interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const local = (): Store => globalThis.localStorage;

/** undefined when the store would not answer, null only when there is nothing there */
export function tryRead(key: string, store: Store = local()): string | null | undefined {
  try {
    return store.getItem(key);
  } catch {
    return undefined;
  }
}

export function tryWrite(key: string, value: string, store: Store = local()): boolean {
  try {
    store.setItem(key, value);
    return store.getItem(key) === value;
  } catch {
    return false;
  }
}

export function tryRemove(key: string, store: Store = local()): boolean {
  try {
    store.removeItem(key);
    return store.getItem(key) === null;
  } catch {
    return false;
  }
}
