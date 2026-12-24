import { test } from "node:test";
import assert from "node:assert/strict";
import { MAPS } from "../src/content/maps.ts";
import { CRITTERS, HZ, TOWERS, starsFor } from "../src/engine/rules.ts";
import { loadWorld, saveWorld, staleLayout } from "../src/engine/save.ts";
import {
  build, canBuild, canStartWave, createWorld, critterAt, fingerprint, layoutOf, refundOf, sell, startWave, stars, step, targetOf, towerAt, upgrade,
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
  const start = TOWERS.splash.cost + TOWERS.zap.cost;
  const map = line({ coins: start });
  const w = createWorld(map, 1);
  assert.equal(build(w, map, 0, "splash"), true);
  assert.equal(w.coins, start - TOWERS.splash.cost);
  assert.equal(build(w, map, 0, "zap"), false, "the spot is taken");
  assert.equal(build(w, map, 9, "zap"), false, "no such spot");
  w.coins -= 1;
  assert.equal(canBuild(w, map, 1, "zap"), false, "one coin short");
  w.coins += 1;
  assert.equal(build(w, map, 1, "zap"), true, "just enough");
  assert.equal(w.coins, 0);
  assert.equal(build(w, map, 2, "splash"), false, "no coins left");
  assert.equal(w.towers.length, 2);
});

test("a tower never spends its go on a critter already shooed this step", () => {
  const map = line();
  const w = createWorld(map, 1);
  build(w, map, 1, "zap");
  build(w, map, 2, "zap");
  const front = place(w, "normal", 8, 0.5);
  const back = place(w, "tough", 7.5, 100);
  run(w, map, 1);
  assert.ok(!w.critters.includes(front), "the first went poof");
  assert.ok(back.hp < 100, "the second zap went to the one still there");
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

test("slow slows every critter in reach, flyers too, and shoos them a little", () => {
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
  assert.ok(flyer.d < 6.5 + CRITTERS.flyer.speed - 0.3, "the flyer is slowed too");
  assert.ok(walker.hp < 100 && flyer.hp < 100, "a little shooing while it slows");
});

test("a weaker slow never takes over from a stronger one, it only keeps it going", () => {
  const map = line({ spots: [{ x: 6, y: 5 }, { x: 6, y: 7 }] });
  const w = createWorld(map, 1);
  build(w, map, 0, "slow");
  for (let i = 0; i < 3; i++) upgrade(w, 0);
  build(w, map, 1, "slow");
  const c = place(w, "tough", 7, 1000);
  run(w, map, 3);
  assert.equal(c.slowBy, TOWERS.slow.slowBy[3], "the strongest slow holds");
});

test("at least two towers can reach critters that fly", () => {
  assert.ok(Object.values(TOWERS).filter((t) => t.air).length >= 2);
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
  assert.equal(canStartWave(w, map), false, "all out, but still walking: the next wave waits");
  assert.equal(startWave(w, map), false);
  // clear them by hand and the wave is done, with a bonus
  for (const c of w.critters) c.hp = 0;
  const coins = w.coins;
  const ev = run(w, map, 1);
  assert.ok(ev.some((e) => e.t === "cleared"));
  assert.equal(w.phase, "ready");
  assert.equal(canStartWave(w, map), true, "a clear board, so the next wave may come");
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

test("the end of a wave says how many snacks that wave took, counted from where the wave began", () => {
  const map = line({ waves: [wave("1n"), wave("1n"), wave("1n"), wave("1n")] });
  const w = createWorld(map, 1);
  const lost = [];
  // each wave by hand: its own critters at the door, or already shooed
  const wave_ = (kind, d, hp) => {
    startWave(w, map);
    w.pending = [];
    place(w, kind, d, hp);
    for (const e of run(w, map, 5)) if (e.t === "cleared") lost.push(e.lost);
  };
  wave_("normal", 13.95);
  assert.equal(w.snacks, 9);
  wave_("normal", 2, 0);
  wave_("boss", 13.95);
  assert.equal(w.snacks, 9 - CRITTERS.boss.takes);
  assert.deepEqual(lost, [1, 0, CRITTERS.boss.takes], "a clean wave after a leaky one takes none, and a later wave counts only its own");
});

test("the snacks a wave began with are saved with the game, so a reload mid-wave still counts that wave", () => {
  const map = line({ waves: [wave("1n"), wave("1n")] });
  const w = createWorld(map, 1);
  startWave(w, map);
  w.pending = [];
  place(w, "normal", 13.95);
  place(w, "normal", 2);
  run(w, map, 5);
  assert.equal(w.snacks, 9);
  const back = loadWorld(saveWorld(w), [map]);
  assert.equal(back.world.waveSnacks, 10);
  back.world.critters[0].hp = 0;
  const ev = run(back.world, map, 5);
  assert.equal(ev.find((e) => e.t === "cleared")?.lost, 1);
});

test("a game saved before waves remembered their snacks still loads, and counts from where it picked up", () => {
  const map = MAPS[0];
  // exactly what the first release wrote: no record of the snacks the wave began with
  const old = `{"v":1,"map":"first-steps","layout":"${layoutOf(map)}","seed":9,"rng":9,"step":120,"phase":"wave","coins":100,"snacks":9,"wave":1,"pending":[],"critters":[{"id":1,"kind":"normal","path":0,"d":2,"off":0,"hp":0.001,"max":12,"slowUntil":0,"slowBy":1}],"towers":[],"shots":[],"nextId":2}`;
  const back = loadWorld(old, MAPS);
  assert.ok(back, "an old save is read, not put aside");
  assert.equal(back.world.waveSnacks, 9);
  back.world.critters[0].hp = 0;
  const ev = run(back.world, map, 2);
  assert.equal(ev.find((e) => e.t === "cleared")?.lost, 0);
  assert.equal(back.world.phase, "ready");
  // and one saved between waves plays its next wave as any other
  const between = loadWorld(old.replace('"phase":"wave"', '"phase":"ready"').replace(/"critters":\[.*?\]/, '"critters":[]'), MAPS);
  assert.ok(between);
  startWave(between.world, map);
  assert.equal(between.world.waveSnacks, 9);
});

test("later waves take more shooing, by the map's ramp", () => {
  const map = line({ ramp: 0.5, waves: [wave("1n"), wave("1n")] });
  const w = createWorld(map, 1);
  startWave(w, map);
  const first = w.pending[0].hp;
  run(w, map, 1);
  for (const c of w.critters) c.hp = 0;
  run(w, map, 1);
  assert.equal(startWave(w, map), true);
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

test("a game saved on a map whose layout has changed is refused, and known as changed", () => {
  const map = MAPS[2];
  const w = createWorld(map, 3);
  build(w, map, 0, "splash");
  const raw = saveWorld(w);
  const moved = { ...map, paths: [map.paths[0].map((p, i) => (i === 2 ? { x: p.x + 1, y: p.y } : p))] };
  const changed = MAPS.map((m) => (m === map ? moved : m));
  assert.equal(loadWorld(raw, changed), null);
  assert.equal(staleLayout(raw, changed), true);
  assert.equal(staleLayout(raw, MAPS), false);
  assert.ok(loadWorld(raw, MAPS));
  for (const field of ["spots", "waves", "coins", "snacks", "ramp"]) {
    const other = { ...map, [field]: field === "spots" ? map.spots.slice(1) : field === "waves" ? map.waves.slice(1) : map[field] + 1 };
    assert.equal(loadWorld(raw, MAPS.map((m) => (m === map ? other : m))), null, field);
  }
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
    JSON.stringify({ ...good, waveSnacks: 99 }),
    JSON.stringify({ ...good, waveSnacks: good.snacks - 1 }),
    JSON.stringify({ ...good, waveSnacks: "ten" }),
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
