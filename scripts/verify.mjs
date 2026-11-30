// plays every map with the simple bot and proves each one is winnable, losable and the same every
// time: the bot clears it, a player who builds nothing loses it, two runs on one seed end the same,
// and a game saved half way and loaded back ends the same as one that never stopped.
// then the balance gate: a young player who builds at random (40 of her, each with her own dice) wins
// the early maps nearly always and the late ones about half the time, the curve has no walls and no
// sudden easy map, and each tower on its own can win the first map.
import { MAPS } from "../src/content/maps.ts";
import { loadWorld, saveWorld } from "../src/engine/save.ts";
import { fingerprint, stars } from "../src/engine/sim.ts";
import { kid, play, resume } from "./bot.ts";
import { TOWER_KINDS } from "../src/engine/types.ts";

const KIDS = 40;
/** how often a young player wins this map, and her stars when she does */
function kids(map, plan = {}) {
  let won = 0, got = 0;
  for (let seed = 1; seed <= KIDS; seed++) {
    const g = kid(map, { ...plan, seed });
    if (g.phase === "won") { won++; got += stars(g.world, map); }
  }
  return { rate: won / KIDS, stars: won ? got / won : 0 };
}
const BAND = [[0.85, 1], [0.85, 1], [0.6, 1], [0.6, 1], [0.6, 1], [0.3, 0.85], [0.3, 0.85], [0.3, 0.85]];
const rates = [];

const failed = [];
const rows = [];
for (const map of MAPS) {
  const fail = (why) => failed.push(`${map.id}: ${why}`);
  const win = play(map);
  const again = play(map);
  const idle = play(map, { idle: true });
  const weak = play(map, { towers: 2, noUpgrades: true });
  if (win.phase !== "won") fail(`the bot did not win (${win.phase}, ${win.snacks} snacks, wave ${win.world.wave} of ${map.waves.length})`);
  if (idle.phase !== "lost") fail(`building nothing did not lose (${idle.phase})`);
  if (fingerprint(win.world) !== fingerprint(again.world)) fail("two runs on one seed ended differently");
  if (map.spots.length < 8) fail(`only ${map.spots.length} build spots`);

  // stop half way, save, load, carry on: the same ending as never stopping
  const half = play(map, { limit: Math.floor(win.steps / 2) }).world;
  const back = loadWorld(saveWorld(half), MAPS);
  if (!back) fail("a game half way through does not load back");
  else if (fingerprint(resume(back.world, map).world) !== fingerprint(win.world)) fail("a saved and loaded game ended differently");

  const k = kids(map);
  rates.push(k.rate);
  const [lo, hi] = BAND[MAPS.indexOf(map)];
  if (k.rate < lo || k.rate > hi) fail(`a young player wins ${k.rate * 100}%, outside ${lo * 100}-${hi * 100}%`);
  if (MAPS.indexOf(map) === 0)
    for (const only of TOWER_KINDS) {
      const one = kids(map, { only });
      if (one.rate < 0.5) fail(`${only} towers alone win the first map only ${one.rate * 100}%`);
    }
  rows.push({
    map: map.id,
    waves: map.waves.length,
    spots: map.spots.length,
    bot: `${win.phase}, ${stars(win.world, map)} stars, ${win.snacks}/${map.snacks} snacks, ${win.towers} towers`,
    "taken by wave": win.taken.join(" "),
    "young player": `${Math.round(k.rate * 100)}% won, ${k.stars.toFixed(1)} stars`,
    "two towers": `${weak.phase} at wave ${weak.world.wave}`,
    "no towers": `${idle.phase} at wave ${idle.world.wave}`,
    minutes: +(win.steps / 30 / 60).toFixed(1),
  });
}

for (let i = 1; i < rates.length; i++) {
  if (rates[i] > rates[i - 1] + 0.1) failed.push(`${MAPS[i].id}: easier than the map before it`);
  if (rates[i - 1] - rates[i] > 0.25) failed.push(`${MAPS[i].id}: a wall after ${MAPS[i - 1].id}`);
}
console.table(rows);
if (failed.length) {
  console.error(`FAIL: ${failed.length} problems\n${failed.join("\n")}`);
  process.exit(1);
}
console.log(`PASS: all ${MAPS.length} maps are winnable, losable, and play the same every time`);
