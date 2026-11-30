// what is kept on this device: progress (stars per map, the same in every skin), settings, and the
// game in progress. every slot is read through a full check. a slot that cannot be read is copied
// aside under its own key before anything is written there, and if the copy cannot be made the slot
// is never written at all.
import game from "../../game.json" with { type: "json" };
import { loadWorld, staleLayout } from "../engine/save.ts";
import type { MapDef, World } from "../engine/types.ts";
import { tryRead, tryRemove, tryWrite, type Store } from "./storage.ts";

export const KEYS = {
  progress: `${game.id}:progress`,
  settings: `${game.id}:settings`,
  run: `${game.id}:run`,
  kept: `${game.id}:kept:`,
};

export interface Progress { v: 1; stars: Record<string, number> }
export interface Settings { v: 1; skin: string; sound: boolean; music: boolean }
export interface Run<M extends MapDef = MapDef> { world: World; map: M }

/**
 * ok: read fine. empty: nothing there yet. kept: it could not be read, and is kept safe under
 * `keptAs`. stuck: it could not be read or kept, so it is left alone. blocked: no store at all
 */
export type SlotState = "ok" | "empty" | "kept" | "stuck" | "blocked";
export interface Slot<T> { key: string; value: T; state: SlotState; keptAs?: string; raw?: string }
export const writable = (s: Slot<unknown>) => s.state === "ok" || s.state === "empty" || s.state === "kept";

const obj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const json = (raw: string): unknown => {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
};

export function parseProgress(raw: string): Progress | null {
  const v = json(raw);
  if (!obj(v) || v.v !== 1 || !obj(v.stars)) return null;
  const stars: Record<string, number> = {};
  for (const [id, n] of Object.entries(v.stars)) {
    if (!Number.isInteger(n) || (n as number) < 0 || (n as number) > 3) return null;
    stars[id] = n as number;
  }
  return { v: 1, stars };
}

export function parseSettings(raw: string): Settings | null {
  const v = json(raw);
  if (!obj(v) || v.v !== 1 || typeof v.skin !== "string" || typeof v.sound !== "boolean" || typeof v.music !== "boolean") return null;
  return { v: 1, skin: v.skin, sound: v.sound, music: v.music };
}

/** copies an unreadable save to the first free kept key, or finds it already kept there */
export function keepAside(name: string, raw: string, store?: Store): string | null {
  for (let n = 1; n <= 50; n++) {
    const key = `${KEYS.kept}${name}${n > 1 ? `:${n}` : ""}`;
    const there = tryRead(key, store);
    if (there === undefined) return null;
    if (there === raw) return key;
    if (there !== null) continue;
    return tryWrite(key, raw, store) ? key : null;
  }
  return null;
}

export function openSlot<T>(name: keyof typeof KEYS, parse: (raw: string) => T | null, fallback: () => T, store?: Store): Slot<T> {
  const key = KEYS[name];
  const raw = tryRead(key, store);
  if (raw === undefined) return { key, value: fallback(), state: "blocked" };
  if (raw === null) return { key, value: fallback(), state: "empty" };
  const value = parse(raw);
  if (value !== null) return { key, value, state: "ok" };
  const keptAs = keepAside(name, raw, store);
  return keptAs ? { key, value: fallback(), state: "kept", keptAs, raw } : { key, value: fallback(), state: "stuck", raw };
}

/** writes a slot that may be written, and says whether it stuck */
export function writeSlot(slot: Slot<unknown>, text: string, store?: Store): boolean {
  return writable(slot) && tryWrite(slot.key, text, store);
}
export function clearSlot(slot: Slot<unknown>, store?: Store): boolean {
  return writable(slot) && tryRemove(slot.key, store);
}

export const freshProgress = (): Progress => ({ v: 1, stars: {} });
export const freshSettings = (skin: string): Settings => ({ v: 1, skin, sound: true, music: true });

export function openAll<M extends MapDef>(maps: readonly M[], defaultSkin: string, store?: Store) {
  return {
    progress: openSlot("progress", parseProgress, freshProgress, store),
    settings: openSlot("settings", parseSettings, () => freshSettings(defaultSkin), store),
    run: openSlot<Run<M> | null>("run", (raw) => loadWorld(raw, maps), () => null, store),
  };
}

/** the game in progress was on a map that has changed since: only that game starts fresh */
export const mapChanged = (run: Slot<unknown>, maps: readonly MapDef[]) => run.raw !== undefined && staleLayout(run.raw, maps);

/** a map is open once the one before it has a star. the first is always open */
export const unlocked = (maps: readonly MapDef[], p: Progress, i: number) => i === 0 || (p.stars[maps[i - 1].id] ?? 0) > 0;
export const totalStars = (p: Progress) => Object.values(p.stars).reduce((a, b) => a + b, 0);
