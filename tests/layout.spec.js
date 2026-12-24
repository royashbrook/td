import { test, expect } from "./fixtures.js";
import { KEY, PHONES, SIZES, allOpen, almostLost, buildAt, offScreen, openMap, overflow, run, seed, settled, smallTargets, stepsIn } from "./helpers.js";
import { MAPS } from "../src/content/maps.ts";
import { saveWorld } from "../src/engine/save.ts";
import { build, createWorld } from "../src/engine/sim.ts";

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

for (const [name, viewport] of Object.entries(PHONES))
  test.describe(name, () => {
    test.use({ viewport });
    test("the label over an open ring and the call at the end of a wave never cover each other", async ({ page }) => {
      // a critter a step or so from home, so the ring is open first and the wave ends under it
      const w = JSON.parse(almostLost(0, 10));
      w.critters[0].d -= 1.5;
      await seed(page, { [KEY.run]: JSON.stringify(w) }, { skin: "sweets" });
      await page.goto("/");
      await page.locator("#play").click();
      const found = [];
      const look = async (when) => {
        const clash = await page.evaluate(() => {
          const a = document.querySelector(".ring-label")?.getBoundingClientRect(), b = document.querySelector(".toast")?.getBoundingClientRect();
          return !!a && !!b && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.5 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 0.5;
        });
        if (clash) found.push(`${when}: the label and the call overlap`);
        for (const c of await coveredRing(page)) found.push(`${when}: ${c}`);
      };
      await page.locator('[data-spot="0"]').click();
      await expect(page.locator(".toast")).toContainText("got nibbled");
      await settled(page);
      await look("spot 0, open as the wave ended");
      // and rings opened while the call is up
      for (const spot of [1, 2]) {
        await page.locator(`[data-spot="${spot}"]`).click();
        await expect(page.locator(".ring-btn")).toHaveCount(4);
        await settled(page);
        await expect(page.locator(".toast")).toBeVisible();
        await look(`spot ${spot}, opened under the call`);
      }
      expect(found).toEqual([]);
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
