import { test, expect } from "./fixtures.js";
import { KEY, PHONES, SIDEWAYS, SIZES, allOpen, almostLost, buildAt, offScreen, openMap, overflow, run, seed, settled, smallTargets, stepsIn } from "./helpers.js";
import { MAPS } from "../src/content/maps.ts";
import { saveWorld } from "../src/engine/save.ts";
import { build, createWorld, tracksOf } from "../src/engine/sim.ts";

/** the game in progress on a map, with some of the world set by hand */
const saved = (map, over) => saveWorld(Object.assign(createWorld(map, 9), over));
/** a wave under way whose critters are a long way off, so nothing changes while it is measured */
const underWay = { phase: "wave", pending: [{ at: 1e9, kind: "normal", path: 0, hp: 12 }] };

/**
 * every tower picture and price on the open ring, checked for being covered: the price by its own
 * picture or anything else, and both by the label over the ring or any other call on the board
 */
const coveredRing = (page) =>
  page.evaluate(() => {
    const out = [];
    const box = (el) => el.getBoundingClientRect();
    const overlap = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
    const calls = [...document.querySelectorAll(".ring-label, .hint, .toast")].filter((el) => el.offsetParent !== null);
    for (const btn of document.querySelectorAll(".ring-btn")) {
      const name = btn.id || btn.dataset.kind;
      // the label is not hit by a tap (it lets taps through), so it is measured by its box, as the picture is
      for (const part of btn.querySelectorAll("canvas, .price"))
        for (const call of calls)
          if (overlap(box(part), box(call))) out.push(`${name}: "${call.textContent}" covers the ${part.matches("canvas") ? "picture" : "price"}`);
      const price = btn.querySelector(".price");
      const p = box(price), b = box(btn);
      // the picture as drawn: the canvas itself, which is what covered the price
      const icon = btn.querySelector("canvas");
      if (icon && overlap(box(icon), p))
        out.push(`${name}: the picture overlaps the price by ${Math.round(Math.min(box(icon).bottom, p.bottom) - Math.max(box(icon).top, p.top))}px`);
      // the middle and both ends of the price line are the price itself, not the picture or a neighbour
      for (const x of [p.left + 2, (p.left + p.right) / 2, p.right - 2]) {
        const hit = document.elementFromPoint(x, (p.top + p.bottom) / 2);
        if (!price.contains(hit)) out.push(`${name}: ${hit?.tagName.toLowerCase()}.${hit?.className} sits over the price`);
      }
      // and it is inside the round button, not hanging out of it
      const r = b.width / 2, cx = b.left + r, cy = b.top + r;
      for (const [x, y] of [[p.left, p.top], [p.right, p.top], [p.left, p.bottom], [p.right, p.bottom]])
        if (Math.hypot(x - cx, y - cy) > r) out.push(`${name}: the price spills out of the button`);
      if (Math.min(b.width, b.height) < 72) out.push(`${name}: the button shrank to ${Math.round(b.width)}px`);
    }
    return out;
  });

for (const [name, viewport] of Object.entries(SIZES)) {
  test.describe(name, () => {
    test.use({ viewport });

    test("the menu fits with no page scroll, and every control is a finger wide", async ({ page }) => {
      await seed(page);
      await page.goto("/");
      await settled(page);
      expect(await overflow(page)).toBe(false);
      expect(await smallTargets(page)).toEqual([]);
      expect(await offScreen(page, "#play, #about, #howto, .skin")).toEqual([]);
    });

    test("play fits: the whole board, the counters and the buttons, all on screen", async ({ page }) => {
      await seed(page, allOpen());
      await page.goto("/");
      await openMap(page, "big-day");
      await settled(page);
      expect(await overflow(page)).toBe(false);
      expect(await offScreen(page, ".hud, .controls button, #pause, #wave")).toEqual([]);
      const stage = await page.locator(".stage").boundingBox();
      const board = await page.evaluate(() => {
        const c = document.querySelector(".stage canvas").getBoundingClientRect();
        return { w: c.width, h: c.height };
      });
      expect(Math.min(board.w, board.h)).toBeGreaterThan(Math.min(viewport.width, viewport.height) * 0.4);
      expect(stage.y + stage.height).toBeLessThanOrEqual(viewport.height + 1);
      expect(await smallTargets(page)).toEqual([]);
      // each build spot owns its own area: no two of them touch
      const touching = await page.evaluate(() => {
        const c = [...document.querySelectorAll(".spot")].map((el) => { const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, r: r.width / 2 }; });
        return c.flatMap((p, i) => c.slice(i + 1).filter((q) => Math.hypot(p.x - q.x, p.y - q.y) < p.r + q.r).map(() => i));
      });
      expect(touching).toEqual([]);
      // the ring round a spot near each corner of the board stays on screen and clear to tap
      for (const spot of [0, 12]) {
        await page.locator(`[data-spot="${spot}"]`).click();
        await expect(page.locator(".ring-btn")).toHaveCount(4);
        expect(await offScreen(page, ".ring-btn")).toEqual([]);
        expect(await smallTargets(page)).toEqual([]);
        await page.locator(`[data-spot="${spot}"]`).click();
      }
    });
  });
}

// the sizes above and the shorter phones, for what depends on height and width
for (const [name, viewport] of Object.entries({ ...SIZES, ...PHONES })) {
  test.describe(name, () => {
    test.use({ viewport });

    test("the board stays put when the coins or the wave label change, and the label is all on screen", async ({ context }) => {
      const map = MAPS.at(-1), n = map.waves.length;
      const states = [
        ["99 coins before the first wave", { coins: 99 }],
        ["150 coins before the first wave", { coins: 150 }],
        ["7 coins in wave 1", { coins: 7, wave: 1, ...underWay }],
        ["1234 coins in wave 1", { coins: 1234, wave: 1, ...underWay }],
        [`100 coins between waves ${n - 1} and ${n}`, { coins: 100, wave: n - 1 }],
        [`9999 coins in wave ${n}`, { coins: 9999, wave: n, ...underWay }],
      ];
      const seen = [];
      for (const [name, over] of states) {
        // a fresh tab each time: a page that is left writes its own game back as it goes
        for (const old of context.pages()) await old.close();
        const page = await context.newPage();
        await seed(page, { ...allOpen(), [KEY.run]: saved(map, over) });
        await page.goto("/");
        await page.locator("#play").click();
        await settled(page);
        const now = await page.evaluate(() => {
          const s = document.querySelector(".stage").getBoundingClientRect();
          const p = document.querySelector('[data-spot="0"]').getBoundingClientRect();
          return { label: document.querySelector("#wave").textContent, board: [s.x, s.y, s.width, s.height, p.x, p.y].map(Math.round) };
        });
        seen.push({ name, ...now, off: await offScreen(page, "#wave") });
      }
      for (const s of seen) expect(s.board, `board at ${s.name} ("${s.label}") against ${seen[0].name}`).toEqual(seen[0].board);
      for (const s of seen) expect(s.off, `the label "${s.label}" at ${s.name} is all on screen`).toEqual([]);
    });

    test("every tower picture and price on the ring is in plain sight, in every skin, round every spot", async ({ context }) => {
      test.setTimeout(240000);
      const map = MAPS[0];
      // one game with every spot free, for the build ring, and one with a tower on every spot, for the upgrade
      const empty = createWorld(map, 9);
      empty.coins = 60;
      const full = createWorld(map, 9);
      full.coins = 9999;
      map.spots.forEach((_, i) => build(full, map, i, "splash"));
      full.coins = 60;
      const found = [];
      for (const skin of ["garden", "space", "sweets"])
        for (const w of [empty, full]) {
          for (const old of context.pages()) await old.close();
          const page = await context.newPage();
          await seed(page, { [KEY.run]: saveWorld(w) }, { skin });
          await page.goto("/");
          await page.locator("#play").click();
          await expect(page.locator(".play")).toBeVisible();
          for (let spot = 0; spot < map.spots.length; spot++) {
            await page.locator(`[data-spot="${spot}"]`).click();
            await expect(page.locator(".ring-btn")).toHaveCount(w === full ? 2 : 4);
            await settled(page);
            for (const c of await coveredRing(page)) found.push(`${skin} spot ${spot}: ${c}`);
            await page.locator(`[data-spot="${spot}"]`).click();
            await expect(page.locator(".ring-btn")).toHaveCount(0);
          }
        }
      expect(found).toEqual([]);
    });
  });
}

// the phones, and the ipad and a phone on their sides, where the board leaves no room above or under it
const ringFirst = [
  ...Object.entries(PHONES).map(([name, viewport]) => [name, viewport, "first-steps", [0, 1, 2]]),
  ["ipad landscape", SIZES["ipad landscape"], "long-bend", [1, 2]],
  ["phone landscape", SIDEWAYS["phone landscape"], "zigzag", [1, 2]],
];
for (const [name, viewport, mapId, [first, ...more]] of ringFirst)
  test.describe(name, () => {
    test.use({ viewport });
    test(`the label over an open ring and the call at the end of a wave never cover each other, ${mapId}`, async ({ page }) => {
      // a critter a step or so from home, so the ring is open first and the wave ends under it
      const i = MAPS.findIndex((m) => m.id === mapId);
      const w = JSON.parse(almostLost(i, MAPS[i].snacks));
      w.critters[0].d -= 1.5;
      await seed(page, { [KEY.run]: JSON.stringify(w) }, { skin: "sweets" });
      await page.goto("/");
      await page.locator("#play").click();
      const found = [];
      const look = async (when) => {
        // a label that is not there covers nothing, so first it has to be there, whole, in plain sight
        await expect(page.locator(".ring-label"), `${when}: the label is on screen`).toBeVisible();
        expect(await offScreen(page, ".ring-label"), `${when}: the label is all on screen`).toEqual([]);
        const clash = await page.evaluate(() => {
          const a = document.querySelector(".ring-label")?.getBoundingClientRect(), b = document.querySelector(".toast")?.getBoundingClientRect();
          return !!a && !!b && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
        });
        if (clash) found.push(`${when}: the label and the call overlap`);
        for (const c of await coveredRing(page)) found.push(`${when}: ${c}`);
      };
      await page.locator(`[data-spot="${first}"]`).click();
      await expect(page.locator(".toast")).toContainText("got nibbled");
      await settled(page);
      await look(`spot ${first}, open as the wave ended`);
      // and rings opened while the call is up
      for (const spot of more) {
        await page.locator(`[data-spot="${spot}"]`).click();
        await expect(page.locator(".ring-btn")).toHaveCount(4);
        await settled(page);
        await expect(page.locator(".toast")).toBeVisible();
        await look(`spot ${spot}, opened under the call`);
      }
      expect(found).toEqual([]);
    });
  });

/** the call at the end of a wave held up for as long as a test needs it: only the game's call timer is stretched */
const holdCalls = (page) =>
  page.addInitScript(() => {
    const later = window.setTimeout;
    window.setTimeout = (fn, ms, ...rest) => later(fn, ms >= 1800 && ms <= 6000 ? 1e9 : ms, ...rest);
  });
/** a critter on the doorstep in wave 1, so the wave ends with a call in a moment */
const atTheDoor = (map, w) =>
  Object.assign(w, {
    wave: 1, phase: "wave", nextId: w.nextId + 1,
    critters: [{ id: w.nextId, kind: "normal", path: 0, d: tracksOf(map)[0].length - 0.05, off: 0, hp: 12, max: 12, slowUntil: 0, slowBy: 1 }],
  });

/**
 * every spot on the board opened in turn, and the ring's label measured against the ring's buttons, a call
 * that is up, the towers on the board and the edge of the stage. with `sell`, the sell question as well
 */
const sweepLabels = (page, sell) =>
  page.evaluate(async (sell) => {
    const frame = () => new Promise(requestAnimationFrame);
    const box = (el) => el.getBoundingClientRect();
    const overlap = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
    // the label settles once it knows its own size: wait for two frames in a row with it in one place
    const still = async () => {
      let last = "";
      for (let i = 0; i < 30; i++) {
        await frame();
        const now = JSON.stringify(box(document.querySelector(".ring-label")));
        if (i > 1 && now === last) return;
        last = now;
      }
    };
    const out = [];
    const look = (spot, what) => {
      const label = document.querySelector(".ring-label"), L = box(label), stage = box(document.querySelector(".stage"));
      const call = document.querySelector(".toast");
      const at = `spot ${spot} ${what}`;
      for (const btn of document.querySelectorAll(".ring-btn")) {
        if (overlap(L, box(btn.querySelector(".price")))) out.push(["the label on a ring price", `${at}: "${label.textContent}" over ${btn.id}`]);
        const picture = btn.querySelector("canvas");
        if (picture && overlap(L, box(picture))) out.push(["the label on a ring picture", `${at}: "${label.textContent}" over ${btn.id}`]);
      }
      if (call && overlap(L, box(call))) out.push(["the label on the call", `${at}: "${label.textContent}" over "${call.textContent}"`]);
      // an empty spot under the label is only counted: it still takes a tap, and its + shows round the label
      for (const s of document.querySelectorAll('.spot[data-tower=""][aria-expanded="false"]'))
        if (overlap(L, box(s))) out.push(["the label on an empty spot", `${at}: "${label.textContent}" over spot ${s.dataset.spot}`]);
      const towers = [...document.querySelectorAll('.spot:not([data-tower=""])')];
      const under = towers.filter((t) => overlap(L, box(t)));
      if (under.length) {
        // is there a place in the stage, 4px clear of every ring button, the call and every tower, that the label would fit?
        const keep = [...document.querySelectorAll(".ring-btn"), ...(call ? [call] : []), ...towers].map(box);
        let room = false;
        for (let y = stage.top + 4; !room && y + L.height <= stage.bottom - 4; y += 8)
          for (let x = stage.left + 4; !room && x + L.width <= stage.right - 4; x += 8)
            room = !keep.some((o) => x - 4 < o.right && x + L.width + 4 > o.left && y - 4 < o.bottom && y + L.height + 4 > o.top);
        for (const t of under)
          out.push([room ? "the label on a tower, with room elsewhere" : "the label on a tower, no room elsewhere", `${at}: "${label.textContent}" over the tower on spot ${t.dataset.spot}`]);
      }
      if (L.left < stage.left || L.top < stage.top || L.right > stage.right || L.bottom > stage.bottom) out.push(["the label cut off", `${at}: "${label.textContent}"`]);
    };
    for (const spot of document.querySelectorAll(".spot")) {
      spot.click();
      await still();
      look(spot.dataset.spot, "ring");
      if (sell) {
        document.querySelector("#sell").click();
        await still();
        look(spot.dataset.spot, "sell question");
      }
      spot.click();
      await frame();
    }
    return out;
  }, sell);

// the label over the ring never hides a tower picture or price on the ring, on any map, at any size, with
// or without a call up; and where there is room for it, it hides no call and no tower on the board either
for (const [name, viewport] of Object.entries({ ...SIZES, ...PHONES, ...SIDEWAYS }))
  test.describe(name, () => {
    test.use({ viewport });
    test("the label over the ring keeps clear of the ring, the call and the towers, round every spot on every map", async ({ context }) => {
      test.setTimeout(600000);
      const found = [];
      for (const map of MAPS) {
        const empty = () => Object.assign(createWorld(map, 9), { coins: 60 });
        const full = () => {
          const w = Object.assign(createWorld(map, 9), { coins: 99999 });
          map.spots.forEach((_, i) => build(w, map, i, "splash"));
          return Object.assign(w, { coins: 60 });
        };
        for (const [what, w, call] of [
          ["build rings", empty(), false],
          ["build rings with a call up", atTheDoor(map, empty()), true],
          ["upgrade rings", full(), false],
          ["upgrade rings with a call up", atTheDoor(map, full()), true],
        ]) {
          for (const old of context.pages()) await old.close();
          const page = await context.newPage();
          await holdCalls(page);
          await seed(page, { [KEY.run]: saveWorld(w) }, { skin: "sweets" });
          await page.goto("/");
          await page.locator("#play").click();
          await expect(page.locator(".play")).toBeVisible();
          if (call) await expect(page.locator(".toast")).toBeVisible();
          await settled(page);
          for (const [kind, where] of await sweepLabels(page, w.towers.length > 0)) found.push({ kind, where: `${map.id} ${what} ${where}` });
        }
      }
      const count = (kind) => found.filter((f) => f.kind === kind).length;
      const kinds = [...new Set(found.map((f) => f.kind))];
      console.log(`${name}: ${kinds.map((k) => `${k} ${count(k)}`).join(", ") || "nothing covered"}`);
      const allowed = ["the label on a tower, no room elsewhere", "the label on an empty spot"];
      expect(found.filter((f) => !allowed.includes(f.kind)).map((f) => `${f.kind}, ${f.where}`)).toEqual([]);
    });
  });

/**
 * where the label over the ring has always sat with no call up, on an upright phone or ipad (sweets skin,
 * the same games as the sweep): its top in the stage, one letter per opening (a ring, then for a tower its
 * sell question), and always in the middle across. at these sizes, with no call, that place never had a
 * ring button, a tower or an empty spot under it, so the label has no reason to move: the test checks both
 */
const KEPT = {
  "ipad portrait": { tops: [53.1, 905.1], seq: {
    "first-steps": ["aaaaaaaa", "aaaaaaaaaaaaaaaa"], "long-bend": ["abaaaaaaa", "aaaaaaaaaaaaaaaaaa"],
    zigzag: ["aaaaaaaaaaa", "aaaaaaaaaaaaaaaaaaaaaa"], "snail-shell": ["aaaaaaaaaaaa", "aaaaaaaaaaaaaaaaaaaaaaaa"],
    "two-roads": ["aaaaaaaaaaaa", "aaaaaaaaaaaaaaaaaaaaaaaa"], meeting: ["aaaaaaaaaaaa", "aaaaaaaaaaaaaaaaaaaaaaaa"],
    "criss-cross": ["aaaaaaaaaaaa", "aaaaaaaaaaaaaaaaaaaaaaaa"], "big-day": ["aaaaaaaaaaaaa", "aaaaaaaaaaaaaaaaaaaaaaaaaa"] } },
  "phone portrait": { tops: [100.1, 522.1], seq: {
    "first-steps": ["bbbaaaaa", "bbaaaaaaaaaaaaaa"], "long-bend": ["bbbaaaaaa", "bbaaaaaaaaaaaaaaaa"],
    zigzag: ["bbabaaaaaaa", "bbbbaaaaaaaaaaaaaaaaaa"], "snail-shell": ["babaaaaaaaaa", "aaaaaaaaaaaaaaaaaaaaaaaa"],
    "two-roads": ["bbbaaaaaaaaa", "bbaaaaaaaaaaaaaaaaaaaaaa"], meeting: ["aaaaaaaaaaaa", "aaaaaaaaaaaaaaaaaaaaaaaa"],
    "criss-cross": ["bbbbbaaaaaaa", "bbbbaaaaaaaaaaaaaaaaaaaa"], "big-day": ["bbbbaaaaaaaaa", "aaaaaaaaaaaaaaaaaaaaaaaaaa"] } },
  "small phone": { tops: [19.1, 426.1], seq: {
    "first-steps": ["bbbaaaaa", "bbaaaaaaaaaaaaaa"], "long-bend": ["aaaaaaaaa", "aaaaaaaaaaaaaaaaaa"],
    zigzag: ["bbabaaaaaaa", "bbbbaaaaaaaaaaaaaaaaaa"], "snail-shell": ["babaaaaaaaaa", "aaaaaaaaaaaaaaaaaaaaaaaa"],
    "two-roads": ["bbbaaaaaaaaa", "bbaaaaaaaaaaaaaaaaaaaaaa"], meeting: ["aaaaaaaaaaaa", "aaaaaaaaaaaaaaaaaaaaaaaa"],
    "criss-cross": ["bbbbbbaaaaaa", "bbbbbbbbaaaaaaaaaaaaaaaa"], "big-day": ["bbbbabaabaaaa", "bbbbbbbbaaaaaaaaaaaaaaaaaa"] } },
  "smallest phone": { tops: [13.1, 405.1], seq: {
    "first-steps": ["bbbaaaaa", "bbaaaaaaaaaaaaaa"], "long-bend": ["aaaaaaaaa", "aaaaaaaaaaaaaaaaaa"],
    zigzag: ["bbaaaaaaaaa", "bbbbaaaaaaaaaaaaaaaaaa"], "snail-shell": ["baaaaaaaaaaa", "aaaaaaaaaaaaaaaaaaaaaaaa"],
    "two-roads": ["bbaaaaaaaaaa", "bbaaaaaaaaaaaaaaaaaaaaaa"], meeting: ["aaaaaaaaaaaa", "aaaaaaaaaaaaaaaaaaaaaaaa"],
    "criss-cross": ["bbbbababaaaa", "bbbbbbbbaaaaaaaaaaaaaaaa"], "big-day": ["bbbbbbaaaaaaa", "bbbbbbbbaaaaaaaaaaaaaaaaaa"] } },
};
// a few rings sit within a pixel of a place, and webkit's text is a hair narrower or wider, so it has
// always picked the other place for these
const WEBKIT = {
  "phone portrait": { "zigzag build 3": "a", "snail-shell build 1": "b" },
  "small phone": Object.fromEntries([4, 5, 6, 7].map((i) => [`criss-cross upgrade ${i}`, "a"]).concat([0, 1, 2, 3, 4, 5, 6, 7].map((i) => [`big-day upgrade ${i}`, "a"]))),
  "smallest phone": { "criss-cross build 7": "a" },
};
for (const [name, { tops, seq }] of Object.entries(KEPT))
  test.describe(name, () => {
    test.use({ viewport: { ...SIZES, ...PHONES }[name] });
    test("with no call up, the label over the ring sits where it always has and covers nothing, round every spot on every map", async ({ context, browserName }) => {
      test.setTimeout(300000);
      const moved = [];
      for (const map of MAPS)
        for (const [k, full] of [[0, false], [1, true]]) {
          const w = Object.assign(createWorld(map, 9), { coins: 99999 });
          if (full) map.spots.forEach((_, i) => build(w, map, i, "splash"));
          w.coins = 60;
          for (const old of context.pages()) await old.close();
          const page = await context.newPage();
          await seed(page, { [KEY.run]: saveWorld(w) }, { skin: "sweets" });
          await page.goto("/");
          await page.locator("#play").click();
          await expect(page.locator(".play")).toBeVisible();
          const seen = await page.evaluate(async (full) => {
            const frame = () => new Promise(requestAnimationFrame);
            const at = () => {
              const s = document.querySelector(".stage").getBoundingClientRect(), l = document.querySelector(".ring-label").getBoundingClientRect();
              return [l.top - s.top, l.left + l.width / 2 - s.left - s.width / 2];
            };
            const still = async () => {
              let last = "";
              for (let i = 0; i < 30; i++) {
                await frame();
                const now = JSON.stringify(at());
                if (i > 1 && now === last) return;
                last = now;
              }
            };
            // what the label covers there: any ring button, or any spot, the tapped one too
            const under = () => {
              const l = document.querySelector(".ring-label").getBoundingClientRect();
              return [...document.querySelectorAll(".ring-btn, .spot")].filter((el) => {
                const o = el.getBoundingClientRect();
                return l.left < o.right && l.right > o.left && l.top < o.bottom && l.bottom > o.top;
              }).map((el) => el.id || `spot ${el.dataset.spot}`);
            };
            const out = [];
            for (const spot of document.querySelectorAll(".spot")) {
              spot.click();
              await still();
              out.push([...at(), under()]);
              if (full) {
                document.querySelector("#sell").click();
                await still();
                out.push([...at(), under()]);
              }
              spot.click();
              await frame();
            }
            return out;
          }, full);
          const want = seq[map.id][k];
          expect(seen.length, `${map.id}: openings`).toBe(want.length);
          seen.forEach(([top, across, covers], i) => {
            const kind = `${map.id} ${full ? "upgrade" : "build"}`, at = `${kind} opening ${i}`;
            const letter = (browserName === "webkit" && WEBKIT[name]?.[`${kind} ${i}`]) || want[i];
            const was = tops["ab".indexOf(letter)];
            if (Math.abs(top - was) > 1 || Math.abs(across) > 1) moved.push(`${at}: top ${top.toFixed(1)} (was ${was}), ${across.toFixed(1)} off the middle`);
            if (covers.length) moved.push(`${at}: the label covers ${covers.join(", ")}`);
          });
        }
      expect(moved).toEqual([]);
    });
  });

test("turning the ipad mid-game keeps the game, the board fits again, and pause is still there", async ({ page }) => {
  await page.setViewportSize(SIZES["ipad portrait"]);
  await seed(page, allOpen());
  await page.goto("/");
  await openMap(page, "zigzag");
  await buildAt(page, 0, "splash");
  await page.locator("#go").click();
  await expect.poll(async () => (await run(page)).critters).toBeGreaterThan(0);
  const before = await run(page);
  await page.setViewportSize(SIZES["ipad landscape"]);
  await settled(page);
  expect(await overflow(page)).toBe(false);
  expect(await offScreen(page, "#pause, #go, #fast, [data-spot]")).toEqual([]);
  const after = await run(page);
  expect(after.towers).toEqual(before.towers);
  expect(after.wave).toBe(before.wave);
  expect(after.step).toBeGreaterThanOrEqual(before.step);
  // the spot buttons moved with the board: each still sits over its own spot
  const spot = await page.locator('[data-spot="0"]').boundingBox();
  const canvas = await page.locator(".stage canvas").boundingBox();
  expect(spot.x).toBeGreaterThan(canvas.x);
  expect(spot.x + spot.width).toBeLessThan(canvas.x + canvas.width);
  await page.locator("#pause").click();
  await expect(page.getByRole("heading", { name: "paused" })).toBeVisible();
  expect(await stepsIn(page, 400)).toBe(0);
  await page.setViewportSize(SIZES["ipad portrait"]);
  await expect(page.locator("#resume")).toBeVisible();
  await page.locator("#resume").click();
  expect((await run(page)).towers).toEqual(before.towers);
});
