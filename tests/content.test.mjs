import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import { MAPS } from "../src/content/maps.ts";
import { distanceTo, track } from "../src/engine/path.ts";
import { BOARD, PATH_HALF, SPOT_RADIUS } from "../src/engine/rules.ts";
import { CRITTER_KINDS, TOWER_KINDS } from "../src/engine/types.ts";
import { SKINS } from "../src/skins/index.ts";

test("eight maps, growing from one short path to two paths that cross", () => {
  assert.equal(MAPS.length, 8);
  assert.equal(new Set(MAPS.map((m) => m.id)).size, 8);
  assert.equal(MAPS[0].paths.length, 1);
  assert.ok(MAPS.some((m) => m.paths.length === 2), "some maps have two paths");
  const length = (m) => Math.max(...m.paths.map((p) => track(p).length));
  assert.ok(length(MAPS[0]) < length(MAPS[3]), "the first walk is a short one");
  assert.ok(MAPS[0].waves.length <= MAPS[7].waves.length);
  // the last map's two paths cross each other, and criss-cross's one path crosses itself
  const crosses = (a, b) => {
    for (let i = 0; i + 1 < a.length; i++)
      for (let j = 0; j + 1 < b.length; j++) {
        const [p, q, r, s] = [a[i], a[i + 1], b[j], b[j + 1]];
        const d = (q.x - p.x) * (s.y - r.y) - (q.y - p.y) * (s.x - r.x);
        if (!d) continue;
        const t = ((r.x - p.x) * (s.y - r.y) - (r.y - p.y) * (s.x - r.x)) / d;
        const u = ((r.x - p.x) * (q.y - p.y) - (r.y - p.y) * (q.x - p.x)) / d;
        if (t > 0.01 && t < 0.99 && u > 0.01 && u < 0.99) return true;
      }
    return false;
  };
  const big = MAPS.find((m) => m.id === "big-day");
  assert.ok(crosses(big.paths[0], big.paths[1]), "the big day's paths cross");
  const cc = MAPS.find((m) => m.id === "criss-cross").paths[0];
  assert.ok(crosses(cc.slice(0, 2), cc.slice(3)), "criss-cross crosses itself");
});

test("every map is sound: paths come in from off the board and end at one home, spots are clear and on the board", () => {
  for (const m of MAPS) {
    const home = m.paths[0][m.paths[0].length - 1];
    for (const p of m.paths) {
      const start = p[0], end = p[p.length - 1];
      assert.ok(start.x < 0 || start.y < 0 || start.x > BOARD || start.y > BOARD, `${m.id}: a path starts off the board`);
      assert.deepEqual(end, home, `${m.id}: every path ends at home`);
    }
    const tracks = m.paths.map(track);
    m.spots.forEach((s, i) => {
      assert.ok(s.x - SPOT_RADIUS >= 0 && s.y - SPOT_RADIUS >= 0 && s.x + SPOT_RADIUS <= BOARD && s.y + SPOT_RADIUS <= BOARD, `${m.id} spot ${i} is on the board`);
      for (const t of tracks) assert.ok(distanceTo(t, s) >= PATH_HALF + SPOT_RADIUS, `${m.id} spot ${i} is clear of the road`);
      m.spots.forEach((o, j) => j !== i && assert.ok(Math.hypot(o.x - s.x, o.y - s.y) >= 2 * SPOT_RADIUS, `${m.id} spots ${i} and ${j} do not touch`));
    });
    for (const w of m.waves) for (const g of w) assert.ok(CRITTER_KINDS.includes(g.kind) && g.count > 0 && g.gap > 0);
    assert.ok(m.waves.at(-1).some((g) => g.kind === "boss"), `${m.id} ends with the big one`);
  }
});

test("every skin draws everything, names everything, and is only data", () => {
  assert.deepEqual(SKINS.map((s) => s.id), ["garden", "space", "sweets"]);
  for (const s of SKINS) {
    for (const k of TOWER_KINDS) {
      assert.ok(s.towers[k].layers.length > 2, `${s.id} ${k} tower`);
      assert.ok(s.towers[k].layers.some((l) => l.from === 3), `${s.id} ${k} shows its top level`);
      assert.ok(s.names.towers[k]);
    }
    for (const k of CRITTER_KINDS) {
      assert.ok(s.critters[k].layers.length > 2, `${s.id} ${k} critter`);
      assert.ok(s.names.critters[k]);
    }
    assert.ok(s.names.snack && s.names.snacks.startsWith(s.names.snack), `${s.id} says one snack and many`);
    assert.ok(s.home.layers.length && s.shots.splash.layers.length && s.shots.pop.layers.length && s.ground.decor.length);
    // plain data all the way down: it survives being written out and read back
    assert.deepEqual(JSON.parse(JSON.stringify(s)), s, `${s.id} is plain data`);
    const css = readFileSync("src/app.css", "utf8");
    assert.ok(s.theme === "garden" ? css.includes(":root {") : css.includes(`[data-theme="${s.theme}"]`), `${s.id} has a shell theme`);
  }
});

test("the engine never knows the skin, the screen or the clock", () => {
  for (const f of readdirSync("src/engine")) {
    const src = readFileSync(`src/engine/${f}`, "utf8");
    assert.doesNotMatch(src, /from "\.\.\/(skins|view|ui|lib)\//, `${f} imports only the engine`);
    assert.doesNotMatch(src, /\b(document|window|Date\.now|performance\.now|Math\.random|requestAnimationFrame|localStorage)\b/, `${f} reads nothing from outside`);
    for (const s of SKINS) assert.ok(!src.includes(`"${s.id}"`), `${f} never names a skin`);
  }
});

test("the game's name lives in game.json, and the few files that must repeat it agree", () => {
  const game = JSON.parse(readFileSync("game.json", "utf8"));
  assert.equal(JSON.parse(readFileSync("package.json", "utf8")).name, game.id);
  const wrangler = readFileSync("wrangler.jsonc", "utf8");
  assert.match(wrangler, new RegExp(`"name": "${game.id}"`));
  assert.match(wrangler, new RegExp(`"pattern": "${game.host.replaceAll(".", "\\.")}"`));
  const mirrors = new Set(["game.json", "package.json", "package-lock.json", "wrangler.jsonc"]);
  const tracked = execFileSync("git", ["ls-files"], { encoding: "utf8" }).split("\n").filter(Boolean);
  const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  // the id is short enough to sit inside ordinary words (stdio), so it counts only as a whole word;
  // that also lets identifiers like td_progress or tdProgress through, on purpose, to avoid false hits
  const id = new RegExp(`\\b${escape(game.id)}\\b`, "i");
  // the name in any case and any spacing: words joined by spaces, line breaks, hyphens or underscores
  const name = new RegExp(game.name.trim().split(/\s+/).map(escape).join("[\\s_-]*"), "i");
  const spells = (text) => id.test(text) || name.test(text);
  const said = tracked.filter((f) => !mirrors.has(f) && !/\.png$/.test(f) && spells(readFileSync(f, "utf8")));
  assert.deepEqual(said, [], "no other file spells the name out");
});

test("the code makes no network calls and carries no ads or analytics", () => {
  const files = execFileSync("git", ["ls-files", "src"], { encoding: "utf8" }).split("\n").filter(Boolean);
  for (const f of files) {
    const src = readFileSync(f, "utf8");
    const fetches = [...src.matchAll(/fetch\(([^)]*)\)/g)].map((m) => m[1]);
    for (const a of fetches) assert.match(a, /update-probe|req\b/, `${f}: only the update probe and the worker fetch`);
    assert.doesNotMatch(src, /XMLHttpRequest|WebSocket|sendBeacon|EventSource|gtag|analytics|adsbygoogle/i, f);
  }
});
