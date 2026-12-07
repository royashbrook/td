// local state only. a blocked or full store (private mode, a strict browser) must never stop a kid
// playing: reads fall back to nothing, writes report whether they stuck, so the screen can say "not
// saving" instead of pretending. even reaching for the store can throw, so that is inside the try too.

/** the parts of localStorage this needs, so the rules can be tested without a browser */
export interface Store {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const pick = (store?: Store): Store => store ?? globalThis.localStorage;

/** undefined when the store would not answer, null only when there is nothing there */
export function tryRead(key: string, store?: Store): string | null | undefined {
  try {
    return pick(store).getItem(key);
  } catch {
    return undefined;
  }
}

export function tryWrite(key: string, value: string, store?: Store): boolean {
  try {
    const s = pick(store);
    s.setItem(key, value);
    return s.getItem(key) === value;
  } catch {
    return false;
  }
}

export function tryRemove(key: string, store?: Store): boolean {
  try {
    const s = pick(store);
    s.removeItem(key);
    return s.getItem(key) === null;
  } catch {
    return false;
  }
}
