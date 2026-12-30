import { test, expect } from "./fixtures.js";
import { KEY, PHONES, SIDEWAYS, SIZES, allOpen, almostLost, openMap, run, seed, settled } from "./helpers.js";
import { MAPS } from "../src/content/maps.ts";
import { TOWER_KINDS } from "../src/engine/types.ts";
import { saveWorld } from "../src/engine/save.ts";
import { build, createWorld } from "../src/engine/sim.ts";

const SCREENS = {
  ...SIZES,
  "ipad in a browser": { width: 810, height: 1010 },
  "small tablet": { width: 600, height: 1024 },
  "smallest phone": PHONES["smallest phone"],
  "tiny phone": { width: 320, height: 568 },
  ...SIDEWAYS,
  "tiny phone landscape": { width: 568, height: 320 },
  "phone landscape with browser bars": { width: 640, height: 260 },
};

/**
 * every spot on the open map tapped in turn: where its choices are, what they cover, and whether anything
 * outside the tray moved. the board is worked out from where two of its spots sit, 12 tiles a side
 */
const sweep = (page, spots) =>
  page.evaluate(async (spots) => {
    const turn = (ms = 0) => new Promise((r) => setTimeout(r, ms));
    const box = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; };
    const flat = (b) => [b.l, b.t, b.r, b.b].map(Math.round).join();
    const overlap = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 0.5 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 0.5;
    const within = (a, b) => a.l >= b.l - 0.5 && a.t >= b.t - 0.5 && a.r <= b.r + 0.5 && a.b <= b.b + 0.5;
    const around = () => [...document.querySelectorAll(".stage, .spot, .hud > *, .controls button")].map((el) => flat(box(el))).join(" ");
    const mid = (i) => { const b = box(document.querySelector(`[data-spot="${i}"]`)); return { x: (b.l + b.r) / 2, y: (b.t + b.b) / 2 }; };
    const far = spots.findIndex((s) => Math.abs(s.x - spots[0].x) > 2);
    const tile = (mid(far).x - mid(0).x) / (spots[far].x - spots[0].x);
    const left = mid(0).x - spots[0].x * tile, top = mid(0).y - spots[0].y * tile;
    const board = { l: left, t: top, r: left + 12 * tile, b: top + 12 * tile };
    const before = around(), problems = new Set(), empty = new Set(), built = new Set();
    for (const spot of document.querySelectorAll(".spot")) {
      spot.click();
      await turn();
      const all = [...document.querySelectorAll('[id^="build-"], #upgrade, #sell')];
      const at = `spot ${spot.dataset.spot}`;
      (spot.dataset.tower ? built : empty).add(all.map((el) => `${el.id} ${flat(box(el))}`).join("  "));
      all.forEach((el, i) => {
        const b = box(el);
        if (overlap(b, board)) problems.add(`${at}: ${el.id} is over the board`);
        for (const other of document.querySelectorAll(".hud > :not(.grow), .controls button")) if (overlap(b, box(other))) problems.add(`${at}: ${el.id} is over ${other.id}`);
        if (all.slice(i + 1).some((o) => overlap(b, box(o)))) problems.add(`${at}: ${el.id} is over another choice`);
        if (b.l < 0 || b.t < 0 || b.r > innerWidth || b.b > innerHeight) problems.add(`${at}: ${el.id} is off the screen`);
        if (Math.min(b.r - b.l, b.b - b.t) < 44) problems.add(`${at}: ${el.id} is under 44px`);
        // the picture and the price whole, inside the button, neither on the other
        const parts = [...el.querySelectorAll("canvas, .price")].map(box);
        if (!parts.every((p) => p.r > p.l && p.b > p.t && within(p, b))) problems.add(`${at}: ${el.id} has a picture or price hanging out`);
        if (parts.length > 1 && overlap(parts[0], parts[1])) problems.add(`${at}: ${el.id} has its picture over its price`);
        // the words: none broken across two lines, and none past the edge of its button, in whatever font this is
        const text = el.querySelector(".word")?.firstChild, inner = { l: b.l + el.clientLeft, t: b.t + el.clientTop, r: b.r - el.clientLeft, b: b.b - el.clientTop };
        for (const word of text?.data.matchAll(/\S+/g) ?? []) {
          const range = document.createRange();
          range.setStart(text, word.index);
          range.setEnd(text, word.index + word[0].length);
          const lines = [...range.getClientRects()].map((r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom }));
          if (lines.length !== 1) problems.add(`${at}: "${word[0]}" on ${el.id} is broken across lines`);
          // letters sit inside their line with room to spare above and below, so a fifth of it may touch the edge
          for (const r of lines) { const spare = (r.b - r.t) / 5; if (!within({ ...r, t: r.t + spare, b: r.b - spare }, inner)) problems.add(`${at}: "${word[0]}" on ${el.id} is cut`); }
        }
      });
      if (around() !== before) problems.add(`${at}: opening it moved something`);
      spot.click();
      await turn();
    }
    // anything that moves a moment later, once sizes are measured again
    document.querySelector(".spot").click();
    await turn(120);
    if (around() !== before) problems.add("something moved a moment after opening");
    document.querySelector(".spot").click();
    await turn(120);
    if (around() !== before) problems.add("something moved a moment after closing");
    return { problems: [...problems], empty: [...empty], built: [...built] };
  }, spots);

for (const [name, viewport] of Object.entries(SCREENS))
  test.describe(name, () => {
    test.use({ viewport });
    test("the choices are in one place and one order for every spot on every map, off the board, and nothing moves", async ({ page }) => {
      // the first map has a tower on every other spot; the skin is the one with the longest names
      const w = createWorld(MAPS[0], 9);
      w.coins = 9999;
      MAPS[0].spots.forEach((_, i) => i % 2 && build(w, MAPS[0], i, "splash"));
      w.coins = 60;
      await seed(page, { ...allOpen(), [KEY.run]: saveWorld(w) }, { skin: "sweets" });
      await page.goto("/");
      const problems = [], empty = new Set(), built = new Set();
      for (const map of MAPS) {
        await page.locator(`[data-map="${map.id}"]`).click();
        if (map === MAPS[1]) await page.locator("#confirm-switch").click();
        await expect(page.locator(".spot")).toHaveCount(map.spots.length);
        await settled(page);
        const seen = await sweep(page, map.spots);
        problems.push(...seen.problems.map((p) => `${map.id} ${p}`));
        seen.empty.forEach((s) => empty.add(s));
        seen.built.forEach((s) => built.add(s));
        await page.locator("#pause").click();
        await page.locator("#maps").click();
      }
      expect(problems).toEqual([]);
      expect([...empty], "the four towers, the same everywhere").toHaveLength(1);
      expect([...built], "the two choices for a built tower, the same everywhere").toHaveLength(1);
      // and read left to right, top to bottom, they are in the one order
      const order = [...empty][0].split("  ").map((s) => { const [id, at] = s.split(" "); const [l, t] = at.split(",").map(Number); return { id, l, t }; });
      expect(order.sort((a, b) => a.t - b.t || a.l - b.l).map((o) => o.id)).toEqual(TOWER_KINDS.map((k) => `build-${k}`));
    });
  });

test("a tower that costs too much answers a tap with how many more coins it needs, and is never bought", async ({ page }) => {
  const w = createWorld(MAPS[0], 9);
  w.coins = 45;
  await seed(page, { [KEY.run]: saveWorld(w) });
  await page.goto("/");
  await page.locator("#play").click();
  await page.locator('[data-spot="0"]').click();
  await expect(page.locator("#build-pop")).toHaveAttribute("aria-disabled", "true");
  await page.locator("#build-pop").click({ force: true });
  await expect(page.getByText("you need 20 more coins")).toBeVisible();
  await page.locator("#build-splash").click({ force: true });
  await expect(page.getByText("you need 5 more coins")).toBeVisible();
  // the keyboard gets the same answer
  await page.locator("#build-zap").focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("you need 20 more coins")).toBeVisible();
  expect(await run(page)).toMatchObject({ coins: 45, towers: [] });
  // another spot starts afresh
  await page.locator('[data-spot="1"]').click();
  await expect(page.getByText("pick a tower")).toBeVisible();
  await expect(page.getByText("more coins")).toHaveCount(0);
});

test("a built tower says it can be made better, in words, and how far off it is, up to the top level", async ({ page }) => {
  const w = createWorld(MAPS[0], 9);
  build(w, MAPS[0], 0, "splash");
  build(w, MAPS[0], 1, "splash");
  w.towers[1].level = 3;
  w.coins = 39;
  await seed(page, { [KEY.run]: saveWorld(w) });
  await page.goto("/");
  await page.locator("#play").click();
  await page.locator('[data-spot="0"]').click();
  await expect(page.getByText("sprinkler · level 1")).toBeVisible();
  await expect(page.locator("#upgrade")).toContainText("make it better");
  await page.locator("#upgrade").click({ force: true });
  await expect(page.getByText("you need 1 more coin", { exact: true })).toBeVisible();
  // straight to another spot, with no tap to close first
  await page.locator('[data-spot="1"]').click();
  await expect(page.getByText("sprinkler · level 4")).toBeVisible();
  await expect(page.locator("#upgrade")).toContainText("top level");
  await page.locator("#upgrade").click({ force: true });
  expect(await run(page)).toMatchObject({ coins: 39, towers: [{ level: 0 }, { level: 3 }] });
});

test("after switching from one spot to another, a buy, an upgrade and a sale all land on the one that is open", async ({ page }) => {
  const w = createWorld(MAPS[0], 9);
  w.coins = 500;
  await seed(page, { [KEY.run]: saveWorld(w) });
  await page.goto("/");
  await page.locator("#play").click();
  const open = (spot) => page.locator(`[data-spot="${spot}"]`).click();
  const towers = async () => (await run(page)).towers;
  await open(0);
  await open(1);
  await page.locator("#build-splash").click();
  expect(await towers()).toEqual([{ spot: 1, kind: "splash", level: 0 }]);
  await expect(page.locator('[data-spot="0"]')).toHaveAttribute("aria-label", "build spot 1");
  await open(0);
  await page.locator("#build-splash").click();
  await open(0);
  await open(1);
  await page.locator("#upgrade").click();
  expect((await towers()).map((t) => [t.spot, t.level]).sort()).toEqual([[0, 0], [1, 1]]);
  await open(0);
  await open(1);
  await page.locator("#sell").click();
  await page.locator("#sell").click();
  expect(await towers()).toEqual([{ spot: 0, kind: "splash", level: 0 }]);
});

test("the tray answers while a wave runs: a tower is built and the critters walk on", async ({ page }) => {
  await seed(page);
  await page.goto("/");
  await openMap(page, "first-steps");
  await page.locator("#go").click();
  await expect.poll(async () => (await run(page)).critters).toBeGreaterThan(0);
  await page.locator('[data-spot="0"]').click();
  const before = await run(page);
  await expect.poll(async () => (await run(page)).step).toBeGreaterThan(before.step + 5);
  await page.locator("#build-splash").click();
  expect(await run(page)).toMatchObject({ phase: "wave", towers: [{ spot: 0, kind: "splash" }] });
});

// upright phones, where the call at the end of a wave and the tray share the room under the board
for (const viewport of [PHONES["phone portrait"], PHONES["smallest phone"], SCREENS["tiny phone"]])
  test.describe(`${viewport.width}x${viewport.height}`, () => {
    test.use({ viewport });
    test("the call at the end of a wave never covers a choice, and never sits on the tray's own words", async ({ page }) => {
      // a critter a step or so from home, so the tray is open first and the wave ends over it
      const w = JSON.parse(almostLost(0, 10));
      w.critters[0].d -= 1.5;
      w.coins = 10;
      await seed(page, { [KEY.run]: JSON.stringify(w) }, { skin: "space" });
      await page.goto("/");
      await page.locator("#play").click();
      await page.locator('[data-spot="0"]').click();
      await page.locator("#build-splash").click({ force: true });
      await expect(page.locator(".toast")).toContainText("got nibbled");
      await settled(page);
      const covered = await page.evaluate(() => {
        const call = document.querySelector(".toast").getBoundingClientRect();
        return [...document.querySelectorAll(".tray button, .tray-head")]
          .filter((el) => getComputedStyle(el).visibility !== "hidden")
          .filter((el) => { const r = el.getBoundingClientRect(); return Math.min(r.right, call.right) - Math.max(r.left, call.left) > 0.5 && Math.min(r.bottom, call.bottom) - Math.max(r.top, call.top) > 0.5; })
          .map((el) => el.id || el.className);
      });
      expect(await page.locator(".tray button").count()).toBe(4);
      expect(covered).toEqual([]);
      // the count followed the coins the wave gave (40 short, then 23), and a tap now is answered in plain
      // sight, not under the call
      await expect(page.locator(".tray-head")).toHaveText("you need 23 more coins");
      await page.locator("#build-splash").click({ force: true });
      await expect(page.locator(".tray-head")).toBeVisible({ timeout: 500 });
      expect((await run(page)).towers).toEqual([]);
    });
  });

// a short phone browser: no room under the board for the tray and the start and 2x buttons at once
test.describe("a phone with the browser's bars showing", () => {
  test.use({ viewport: { width: 360, height: 560 } });
  test("the tray takes the place of start and 2x, and a quick second tap never goes through to either", async ({ page }) => {
    await seed(page);
    await page.goto("/");
    await openMap(page, "first-steps");
    await expect(page.locator("#go")).toBeVisible();
    await page.locator('[data-spot="0"]').click();
    await expect(page.locator("#build-splash")).toBeVisible();
    await expect(page.locator("#go")).toBeHidden();
    // a tap that was on its way to start wave as the tray came up buys nothing
    await page.locator('[data-spot="0"]').click();
    await page.evaluate(async () => {
      document.querySelector('[data-spot="0"]').click();
      await new Promise((r) => setTimeout(r));
      document.querySelector("#build-splash").click();
    });
    expect((await run(page)).towers).toEqual([]);
    // a double tap on a tower that sits where start wave was: one tower, no wave, no 2x
    await page.waitForTimeout(600);
    const spot = await page.evaluate(() => {
      const go = document.querySelector("#go").getBoundingClientRect();
      const under = [...document.querySelectorAll('[id^="build-"]')].map((el) => el.getBoundingClientRect()).find((r) => r.left < go.right && r.right > go.left && r.bottom > go.top + 8);
      return { x: Math.max(under.left, go.left) + 12, y: Math.min(under.bottom, go.bottom) - 6 };
    });
    await page.mouse.dblclick(spot.x, spot.y);
    await expect(page.locator("#go")).toBeVisible();
    expect(await run(page)).toMatchObject({ wave: 0, towers: [{ spot: 0 }] });
    // and it works again a moment later
    await page.waitForTimeout(600);
    await page.locator("#go").click();
    expect((await run(page)).wave).toBe(1);
  });
});
