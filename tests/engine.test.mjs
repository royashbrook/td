import { test } from "node:test";
import assert from "node:assert/strict";
import { MAPS } from "../src/content/maps.ts";
import { CRITTERS, HZ, TOWERS, starsFor } from "../src/engine/rules.ts";
import { loadWorld, saveWorld } from "../src/engine/save.ts";
import {
  build, canBuild, canStartWave, createWorld, critterAt, fingerprint, refundOf, sell, startWave, stars, step, targetOf, towerAt, upgrade,
} from "../src/engine/sim.ts";
import { wave } from "../src/content/maps.ts";

// a straight road across the middle, with spots just above it, for tests that need to know
// exactly where everything is
const line = (over = {}) => ({
  id: "line",
  paths: [[{ x: -1, y: 6 }, { x: 13, y: 6 }]],
  spots: [{ x: 3, y: 5 }, { x: 6, y: 5 }, { x: 9, y: 5 }, { x: 6, y: 9.5 }],
  waves: [wave("1n"), wave("1n")],
  coins: 500,
  snacks: 10,
  ramp: 0,
  ...over,
});
const run = (w, map, steps) => {
  const ev = [];
  for (let i = 0; i < steps; i++) ev.push(...step(w, map));
  return ev;
};
/** a critter put straight onto the road, `d` along it */
const place = (w, kind, d, hp = CRITTERS[kind].hp) => {
  const c = { id: w.nextId++, kind, path: 0, d, off: 0, hp, max: hp, slowUntil: 0, slowBy: 1 };
  w.critters.push(c);
  w.phase = "wave";
  return c;
};

test("a tower costs its price, needs a free spot and the coins for it", () => {
  const map = line({ coins: 120 });
  const w = createWorld(map, 1);
  assert.equal(build(w, map, 0, "splash"), true);
  assert.equal(w.coins, 120 - TOWERS.splash.cost);
  assert.equal(build(w, map, 0, "zap"), false, "the spot is taken");
  assert.equal(build(w, map, 9, "zap"), false, "no such spot");
  assert.equal(canBuild(w, map, 1, "pop"), false, "70 coins left, a pop costs 80");
  assert.equal(build(w, map, 1, "zap"), true, "70 coins is just enough for a zap");
  assert.equal(w.coins, 0);
  assert.equal(build(w, map, 2, "splash"), false, "no coins left");
  assert.equal(w.towers.length, 2);
});

test("a tower goes after the critter in reach that is nearest home, and none out of reach", () => {
  const map = line();
  const w = createWorld(map, 1);
  build(w, map, 1, "splash");
  const far = place(w, "normal", 5.5); // x 4.5, in reach of the spot at x 6
  const near = place(w, "normal", 8.5); // x 7.5, in reach and further along
  place(w, "normal", 13); // x 12, out of reach
  assert.equal(targetOf(w, map, towerAt(w, 1)).id, near.id);
  w.critters = w.critters.filter((c) => c !== near);
  assert.equal(targetOf(w, map, towerAt(w, 1)).id, far.id);
  w.critters = w.critters.filter((c) => c !== far);
  assert.equal(targetOf(w, map, towerAt(w, 1)), undefined);
});

test("a splash shot flies, lands and shoos only its own critter", () => {
  const map = line();
  const w = createWorld(map, 1);
  build(w, map, 1, "splash");
  const a = place(w, "tough", 7, 100);
  const b = place(w, "tough", 7, 100);
  const ev = run(w, map, 12);
  assert.ok(ev.some((e) => e.t === "shot"));
  assert.ok(ev.some((e) => e.t === "hit"));
  const hit = [a, b].filter((c) => c.hp < 100);
  assert.equal(hit.length, 1, "one critter shooed, the other untouched");
});

test("a pop burst shoos every walking critter near where it lands, and never a flyer", () => {
  const map = line();
  const w = createWorld(map, 1);
  build(w, map, 1, "pop");
  const a = place(w, "tough", 7.2, 100);
  const b = place(w, "tough", 7.0, 100);
  const flyer = place(w, "flyer", 7.1, 100);
  run(w, map, 20);
  assert.ok(a.hp < 100 && b.hp < 100, "both walkers caught in the burst");
  assert.equal(flyer.hp, 100, "the flyer is above it all");
});

test("slow slows every walker in reach, and flyers fly on at full speed", () => {
  const map = line();
  const w = createWorld(map, 1);
  build(w, map, 1, "slow");
  const walker = place(w, "normal", 6.5, 100);
  const flyer = place(w, "flyer", 6.5, 100);
  const free = createWorld(map, 1);
  const alone = place(free, "normal", 6.5, 100);
  run(w, map, HZ);
  run(free, map, HZ);
  assert.ok(walker.slowUntil > w.step - 1, "the walker is slowed");
  assert.ok(walker.d < alone.d - 0.3, `slowed walker ${walker.d.toFixed(2)} behind ${alone.d.toFixed(2)}`);
  assert.equal(flyer.slowBy, 1);
  assert.ok(Math.abs(flyer.d - (6.5 + CRITTERS.flyer.speed)) < 0.05, "the flyer kept its speed");
});

test("zap reaches far, goes often, and shoos a little at a time", () => {
  const map = line();
  const w = createWorld(map, 1);
  build(w, map, 1, "zap");
  const c = place(w, "tough", 9.9, 1000); // x 8.9, beyond a splash tower's reach
  c.slowUntil = 10 ** 6;
  c.slowBy = 0.0001;
  const ev = run(w, map, HZ);
  const zaps = ev.filter((e) => e.t === "zap").length;
  assert.ok(zaps >= 3, `${zaps} zaps in a second`);
  assert.ok(c.hp < 1000);
  assert.ok(1000 - c.hp < 10, "each zap is small");
});

test("a shooed critter goes poof and leaves its coins", () => {
  const map = line();
  const w = createWorld(map, 1);
  build(w, map, 1, "zap");
  const coins = w.coins;
  place(w, "normal", 6.5, 1);
  place(w, "normal", 0.5, 100); // far back, so the wave is not over and no bonus is paid
  const ev = run(w, map, 5);
  const poof = ev.find((e) => e.t === "poof");
  assert.ok(poof, "it went poof");
  assert.equal(poof.coins, CRITTERS.normal.coins);
  assert.equal(w.critters.length, 1);
  assert.equal(w.coins, coins + CRITTERS.normal.coins);
});

test("a critter that gets home takes snacks, the big one takes more, and no snacks left ends it", () => {
  const map = line({ snacks: 4 });
  const w = createWorld(map, 1);
  place(w, "normal", 13.9);
  let ev = run(w, map, 5);
  assert.equal(w.snacks, 3);
  assert.ok(ev.some((e) => e.t === "snack" && e.left === 3));
  place(w, "boss", 13.95);
  run(w, map, 5);
  assert.equal(w.snacks, 3 - CRITTERS.boss.takes);
  place(w, "quick", 13.95);
  ev = run(w, map, 5);
  assert.equal(w.snacks, 0);
  assert.equal(w.phase, "lost");
  assert.ok(ev.some((e) => e.t === "lost"));
  assert.equal(build(w, map, 2, "splash"), false, "nothing more to do once it is over");
});

test("a wave brings out its critters on time, one wave at a time, and the last one cleared wins", () => {
  const map = line({ waves: [wave("3n"), wave("2q 1t")] });
  const w = createWorld(map, 1);
  assert.equal(canStartWave(w, map), true);
  startWave(w, map);
  assert.equal(w.pending.length, 3);
  assert.equal(canStartWave(w, map), false, "not while this one is still coming out");
  run(w, map, 1);
  assert.equal(w.critters.length, 1);
  run(w, map, HZ * 2);
  assert.equal(w.critters.length, 3, "a second apart");
  assert.equal(canStartWave(w, map), true, "all out, so the next may start early");
  // clear them by hand and the wave is done, with a bonus
  for (const c of w.critters) c.hp = 0;
  const coins = w.coins;
  const ev = run(w, map, 1);
  assert.ok(ev.some((e) => e.t === "cleared"));
  assert.equal(w.phase, "ready");
  assert.ok(w.coins > coins + 3 * CRITTERS.normal.coins);
  startWave(w, map);
  assert.deepEqual(w.pending.map((s) => s.kind), ["quick", "quick", "tough"]);
  assert.equal(canStartWave(w, map), false);
  run(w, map, HZ * 4);
  for (const c of w.critters) c.hp = 0;
  run(w, map, 1);
  assert.equal(w.phase, "won");
  assert.equal(stars(w, map), 3);
});

test("later waves take more shooing, by the map's ramp", () => {
  const map = line({ ramp: 0.5, waves: [wave("1n"), wave("1n")] });
  const w = createWorld(map, 1);
  startWave(w, map);
  const first = w.pending[0].hp;
  run(w, map, 1);
  startWave(w, map);
  assert.equal(w.pending[0].hp, first * 1.5);
});

test("stars count the snacks still there", () => {
  assert.equal(starsFor(10, 10), 3);
  assert.equal(starsFor(8, 10), 3);
  assert.equal(starsFor(7, 10), 2);
  assert.equal(starsFor(4, 10), 2);
  assert.equal(starsFor(3, 10), 1);
  assert.equal(starsFor(1, 10), 1);
  assert.equal(starsFor(0, 10), 0);
});

test("an upgrade costs its price, makes the tower better, and stops at level three", () => {
  const map = line();
  const w = createWorld(map, 1);
  build(w, map, 1, "splash");
  const t = towerAt(w, 1);
  const coins = w.coins;
  assert.equal(upgrade(w, 1), true);
  assert.equal(t.level, 1);
  assert.equal(w.coins, coins - TOWERS.splash.up[0]);
  assert.ok(TOWERS.splash.dmg[1] > TOWERS.splash.dmg[0] && TOWERS.splash.range[1] > TOWERS.splash.range[0]);
  upgrade(w, 1);
  upgrade(w, 1);
  assert.equal(t.level, 3);
  assert.equal(upgrade(w, 1), false, "level three is the top");
  assert.equal(t.spent, TOWERS.splash.cost + TOWERS.splash.up.reduce((a, b) => a + b, 0));
  assert.equal(upgrade(w, 0), false, "no tower there");
  const poor = createWorld(line({ coins: 60 }), 1);
  build(poor, map, 0, "splash");
  assert.equal(upgrade(poor, 0), false, "not enough coins");
});

test("an upgraded tower shoos more each time", () => {
  const shooed = (level) => {
    const map = line();
    const w = createWorld(map, 1);
    build(w, map, 1, "splash");
    for (let i = 0; i < level; i++) upgrade(w, 1);
    const c = place(w, "tough", 7, 1000);
    c.slowUntil = 10 ** 6;
    c.slowBy = 0.0001;
    run(w, map, HZ * 3);
    return 1000 - c.hp;
  };
  const by = [0, 1, 2, 3].map(shooed);
  for (let i = 1; i < 4; i++) assert.ok(by[i] > by[i - 1], `level ${i}: ${by[i]} after ${by[i - 1]}`);
});

test("selling gives back most of what was paid and frees the spot", () => {
  const map = line();
  const w = createWorld(map, 1);
  build(w, map, 2, "pop");
  upgrade(w, 2);
  const paid = TOWERS.pop.cost + TOWERS.pop.up[0];
  const coins = w.coins;
  assert.equal(refundOf(towerAt(w, 2)), Math.floor(paid * 0.75));
  assert.equal(sell(w, 2), true);
  assert.equal(w.coins, coins + Math.floor(paid * 0.75));
  assert.ok(w.coins - coins > paid / 2, "most of it");
  assert.equal(towerAt(w, 2), undefined);
  assert.equal(sell(w, 2), false);
  assert.equal(build(w, map, 2, "zap"), true, "the spot is free again");
});

test("the same seed and the same taps play the same game, and another seed differs", () => {
  const map = MAPS[2];
  const play = (seed) => {
    const w = createWorld(map, seed);
    build(w, map, 0, "splash");
    build(w, map, 3, "pop");
    startWave(w, map);
    run(w, map, 600);
    return fingerprint(w);
  };
  assert.equal(play(7), play(7));
  assert.notEqual(play(7), play(8));
});

test("a game saved part way loads back whole and plays on exactly the same", () => {
  const map = MAPS[4];
  const w = createWorld(map, 42);
  build(w, map, 0, "splash");
  build(w, map, 1, "slow");
  startWave(w, map);
  run(w, map, 200);
  assert.ok(w.critters.length > 0);
  // one critter slowed, so the save has to carry that too
  w.critters[0].slowBy = 0.4;
  w.critters[0].slowUntil = w.step + 20;
  const back = loadWorld(saveWorld(w), MAPS);
  assert.ok(back);
  assert.equal(back.map, map);
  assert.deepEqual(back.world, w);
  run(w, map, 400);
  run(back.world, map, 400);
  assert.equal(fingerprint(back.world), fingerprint(w));
});

test("a save that is not exactly right is refused whole", () => {
  const map = MAPS[0];
  const w = createWorld(map, 3);
  build(w, map, 0, "splash");
  startWave(w, map);
  run(w, map, 60);
  const good = JSON.parse(saveWorld(w));
  const bad = [
    "not json",
    "null",
    JSON.stringify({ ...good, v: 2 }),
    JSON.stringify({ ...good, map: "nowhere" }),
    JSON.stringify({ ...good, coins: -1 }),
    JSON.stringify({ ...good, snacks: 99 }),
    JSON.stringify({ ...good, phase: "dancing" }),
    JSON.stringify({ ...good, towers: [{ ...good.towers[0], kind: "laser" }] }),
    JSON.stringify({ ...good, towers: [good.towers[0], good.towers[0]] }),
    JSON.stringify({ ...good, towers: [{ ...good.towers[0], spot: 99 }] }),
    JSON.stringify({ ...good, critters: [{ ...good.critters[0], hp: 0 }] }),
    JSON.stringify({ ...good, critters: [{ ...good.critters[0], path: 3 }] }),
    JSON.stringify({ ...good, pending: "soon" }),
  ];
  for (const raw of bad) assert.equal(loadWorld(raw, MAPS), null, raw.slice(0, 60));
  assert.ok(loadWorld(JSON.stringify(good), MAPS));
});

test("a critter's place on the road is where the road says", () => {
  const map = line();
  const w = createWorld(map, 1);
  const c = place(w, "normal", 5);
  const p = critterAt(map, c);
  assert.equal(p.x, 4);
  assert.equal(p.y, 6);
});
