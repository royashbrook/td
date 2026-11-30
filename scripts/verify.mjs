// plays every map with the simple bot and proves each one is winnable, losable and the same every
// time: the bot clears it, a player who builds nothing loses it, two runs on one seed end the same,
// and a game saved half way and loaded back ends the same as one that never stopped.
import { MAPS } from "../src/content/maps.ts";
import { loadWorld, saveWorld } from "../src/engine/save.ts";
import { fingerprint, stars } from "../src/engine/sim.ts";
import { play, resume } from "./bot.ts";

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

  rows.push({
    map: map.id,
    waves: map.waves.length,
    spots: map.spots.length,
    bot: `${win.phase}, ${stars(win.world, map)} stars, ${win.snacks}/${map.snacks} snacks, ${win.towers} towers`,
    "taken by wave": win.taken.join(" "),
    "two towers": `${weak.phase} at wave ${weak.world.wave}`,
    "no towers": `${idle.phase} at wave ${idle.world.wave}`,
    minutes: +(win.steps / 30 / 60).toFixed(1),
  });
}

console.table(rows);
if (failed.length) {
  console.error(`FAIL: ${failed.length} problems\n${failed.join("\n")}`);
  process.exit(1);
}
console.log(`PASS: all ${MAPS.length} maps are winnable, losable, and play the same every time`);
