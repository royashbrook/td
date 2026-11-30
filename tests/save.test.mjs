import { test } from "node:test";
import assert from "node:assert/strict";
import { MAPS } from "../src/content/maps.ts";
import { saveWorld } from "../src/engine/save.ts";
import { build, createWorld, startWave, step } from "../src/engine/sim.ts";
import { KEYS, clearSlot, keepAside, mapChanged, openAll, unlocked, writeSlot } from "../src/lib/saves.ts";

/** a store in memory that can be told to refuse */
function memory(entries = {}, { refuseWrites = false, broken = false } = {}) {
  const data = new Map(Object.entries(entries));
  return {
    data,
    getItem(k) {
      if (broken) throw Error("no store");
      return data.has(k) ? data.get(k) : null;
    },
    setItem(k, v) {
      if (broken || refuseWrites) throw Error("full");
      data.set(k, String(v));
    },
    removeItem(k) {
      if (broken) throw Error("no store");
      data.delete(k);
    },
  };
}

test("a fresh device starts with nothing and can save", () => {
  const store = memory();
  const s = openAll(MAPS, "garden", store);
  assert.equal(s.progress.state, "empty");
  assert.deepEqual(s.progress.value.stars, {});
  assert.equal(s.settings.value.skin, "garden");
  assert.equal(s.run.value, null);
  assert.equal(writeSlot(s.progress, JSON.stringify({ v: 1, stars: { "first-steps": 2 } }), store), true);
  assert.equal(openAll(MAPS, "garden", store).progress.value.stars["first-steps"], 2);
});

test("an unreadable save is kept aside under its own key, and a fresh one may then be written", () => {
  const broken = "{not a save";
  const store = memory({ [KEYS.progress]: broken });
  const s = openAll(MAPS, "garden", store);
  assert.equal(s.progress.state, "kept");
  assert.equal(s.progress.keptAs, `${KEYS.kept}progress`);
  assert.equal(store.data.get(s.progress.keptAs), broken);
  assert.equal(writeSlot(s.progress, JSON.stringify({ v: 1, stars: {} }), store), true);
  assert.equal(store.data.get(`${KEYS.kept}progress`), broken, "the kept copy is untouched");
});

test("a second unreadable save never writes over the first one kept", () => {
  const store = memory({ [KEYS.progress]: "first broken", [`${KEYS.kept}progress`]: "older broken" });
  const s = openAll(MAPS, "garden", store);
  assert.equal(s.progress.keptAs, `${KEYS.kept}progress:2`);
  assert.equal(store.data.get(`${KEYS.kept}progress`), "older broken");
  assert.equal(store.data.get(`${KEYS.kept}progress:2`), "first broken");
  // the same broken save seen again is not copied twice
  assert.equal(keepAside("progress", "first broken", store), `${KEYS.kept}progress:2`);
});

test("a save from a newer version is kept, not read and not lost", () => {
  const future = JSON.stringify({ v: 2, stars: { "first-steps": 3 }, gems: 5 });
  const store = memory({ [KEYS.progress]: future });
  const s = openAll(MAPS, "garden", store);
  assert.equal(s.progress.state, "kept");
  assert.equal(store.data.get(s.progress.keptAs), future);
});

test("an unreadable save that cannot be kept aside is never written over", () => {
  const store = memory({ [KEYS.progress]: "broken" }, { refuseWrites: true });
  const s = openAll(MAPS, "garden", store);
  assert.equal(s.progress.state, "stuck");
  assert.equal(writeSlot(s.progress, JSON.stringify({ v: 1, stars: {} }), store), false);
  assert.equal(clearSlot(s.progress, store), false);
  assert.equal(store.data.get(KEYS.progress), "broken");
});

test("no store at all still gives a game to play, and says it is not saving", () => {
  const store = memory({}, { broken: true });
  const s = openAll(MAPS, "garden", store);
  assert.equal(s.progress.state, "blocked");
  assert.equal(s.settings.value.sound, true);
  assert.equal(writeSlot(s.settings, "{}", store), false);
});

test("a game in progress saves and comes back, on the same map", () => {
  const map = MAPS[1];
  const w = createWorld(map, 5);
  build(w, map, 0, "zap");
  startWave(w, map);
  for (let i = 0; i < 90; i++) step(w, map);
  const store = memory({ [KEYS.run]: saveWorld(w) });
  const s = openAll(MAPS, "garden", store);
  assert.equal(s.run.state, "ok");
  assert.equal(s.run.value.map, map);
  assert.deepEqual(s.run.value.world, w);
});

test("a game in progress on a map that does not exist is kept aside", () => {
  const w = createWorld(MAPS[0], 1);
  const raw = saveWorld({ ...w, map: "a-map-from-later" });
  const store = memory({ [KEYS.run]: raw });
  const s = openAll(MAPS, "garden", store);
  assert.equal(s.run.value, null);
  assert.equal(s.run.state, "kept");
  assert.equal(store.data.get(`${KEYS.kept}run`), raw);
});

test("stars are the same whatever the skin, and a star opens the next map", () => {
  const store = memory({ [KEYS.progress]: JSON.stringify({ v: 1, stars: { "first-steps": 1 } }), [KEYS.settings]: JSON.stringify({ v: 1, skin: "space", sound: true, music: false }) });
  const s = openAll(MAPS, "garden", store);
  assert.equal(s.settings.value.skin, "space");
  writeSlot(s.settings, JSON.stringify({ ...s.settings.value, skin: "sweets" }), store);
  const again = openAll(MAPS, "garden", store);
  assert.equal(again.settings.value.skin, "sweets");
  assert.deepEqual(again.progress.value.stars, { "first-steps": 1 });
  assert.equal(unlocked(MAPS, again.progress.value, 0), true);
  assert.equal(unlocked(MAPS, again.progress.value, 1), true);
  assert.equal(unlocked(MAPS, again.progress.value, 2), false);
});

test("stars that make no sense are refused whole", () => {
  for (const bad of [{ v: 1, stars: { a: 4 } }, { v: 1, stars: { a: -1 } }, { v: 1, stars: { a: 1.5 } }, { v: 1, stars: [] }, { v: 1 }]) {
    const store = memory({ [KEYS.progress]: JSON.stringify(bad) });
    assert.equal(openAll(MAPS, "garden", store).progress.state, "kept", JSON.stringify(bad));
  }
});

test("a game in progress on a map that has changed is put aside, and only that: the stars stay", async () => {
  const map = MAPS[3];
  const w = createWorld(map, 4);
  const store = memory({ [KEYS.run]: saveWorld(w), [KEYS.progress]: JSON.stringify({ v: 1, stars: { "first-steps": 3 } }) });
  const changed = MAPS.map((m) => (m === map ? { ...m, coins: m.coins + 5 } : m));
  const s = openAll(changed, "garden", store);
  assert.equal(s.run.value, null);
  assert.equal(s.run.state, "kept");
  assert.equal(mapChanged(s.run, changed), true);
  assert.equal(s.progress.value.stars["first-steps"], 3);
  assert.equal(mapChanged(openAll(MAPS, "garden", memory({ [KEYS.run]: "{broken" })).run, MAPS), false, "a broken save is not a changed map");
});
