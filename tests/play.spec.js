import { test, expect } from "./fixtures.js";
import { KEY, PHONES, SIZES, allOpen, almostLost, almostWon, buildAt, openMap, run, seed, state, stars, stepsIn } from "./helpers.js";
import { TOWERS } from "../src/engine/rules.ts";

test("play starts the first map at once, with a hint to build", async ({ page }) => {
  await seed(page);
  await page.goto("/");
  await expect(page.locator("#play")).toContainText("first steps");
  await page.locator("#play").click();
  await expect(page.locator(".play")).toBeVisible();
  expect((await run(page)).map).toBe("first-steps");
  await expect(page.locator(".hint")).toHaveText("tap a + to build a tower");
});

test("a build spot opens a tray of four towers, and a tap on the board or the same spot closes it", async ({ page }) => {
  await seed(page);
  await page.goto("/");
  await openMap(page, "first-steps");
  await page.locator('[data-spot="2"]').click();
  await expect(page.locator(".tray button")).toHaveCount(4);
  await expect(page.locator("#build-splash")).toHaveAttribute("aria-label", "sprinkler, 50 coins");
  await expect(page.locator('[data-spot="2"]')).toHaveAttribute("aria-expanded", "true");
  // a tap on the board away from any spot
  const box = await page.locator(".stage").boundingBox();
  await page.mouse.click(box.x + 8, box.y + box.height / 2);
  await expect(page.locator(".tray button")).toHaveCount(0);
  await page.locator('[data-spot="2"]').click();
  await expect(page.locator(".tray button")).toHaveCount(4);
  await page.locator('[data-spot="2"]').click();
  await expect(page.locator(".tray button")).toHaveCount(0);
});

test("a tower costs its coins, and towers the coins cannot pay for cannot be picked", async ({ page }) => {
  await seed(page);
  await page.goto("/");
  await openMap(page, "first-steps");
  const before = (await run(page)).coins;
  await buildAt(page, 0, "pop");
  expect((await run(page)).coins).toBe(before - TOWERS.pop.cost);
  await page.locator('[data-spot="1"]').click();
  await expect(page.locator("#build-zap")).toBeEnabled();
  await page.locator("#build-zap").click();
  const left = (await run(page)).coins;
  expect(left).toBe(before - TOWERS.pop.cost - TOWERS.zap.cost);
  expect((await run(page)).towers).toEqual([{ spot: 0, kind: "pop", level: 0 }, { spot: 1, kind: "zap", level: 0 }]);
  // what is left pays for none of them, so none can be picked
  await page.locator('[data-spot="2"]').click();
  for (const kind of ["splash", "slow", "pop", "zap"]) {
    expect(TOWERS[kind].cost).toBeGreaterThan(left);
    await expect(page.locator(`#build-${kind}`)).toBeDisabled();
  }
});

test("a tower can be made better, up to its top level, and sold for most of its cost", async ({ page }) => {
  await seed(page, { [KEY.progress]: stars({}) });
  await page.goto("/");
  await openMap(page, "first-steps");
  await buildAt(page, 3, "splash");
  await buildAt(page, 0, "splash");
  await page.locator('[data-spot="3"]').click();
  await expect(page.locator(".tray-head")).toHaveText("sprinkler · level 1");
  const coins = (await run(page)).coins;
  await page.locator("#upgrade").click();
  expect((await run(page)).towers.find((t) => t.spot === 3).level).toBe(1);
  expect((await run(page)).coins).toBe(coins - TOWERS.splash.up[0]);
  await expect(page.locator(".tray-head")).toHaveText("sprinkler · level 2");
  await expect(page.locator('[data-spot="3"]')).toHaveAttribute("aria-label", "sprinkler, level 2");
  // 60 more is beyond what is left
  await expect(page.locator("#upgrade")).toBeDisabled();
  const left = (await run(page)).coins;
  const refund = Math.floor((TOWERS.splash.cost + TOWERS.splash.up[0]) * 0.75);
  // selling asks once: the first tap only says what it would give back
  await expect(page.locator("#sell")).toContainText("sell");
  await page.locator("#sell").click();
  await expect(page.locator(".tray-head")).toHaveText(`sell the sprinkler for ${refund} coins?`);
  expect((await run(page)).towers).toHaveLength(2);
  await page.locator("#sell").click();
  expect((await run(page)).towers).toEqual([{ spot: 0, kind: "splash", level: 0 }]);
  expect((await run(page)).coins).toBe(left + Math.floor((TOWERS.splash.cost + TOWERS.splash.up[0]) * 0.75));
  await expect(page.locator('[data-spot="3"]')).toHaveAttribute("aria-label", "build spot 4");
});

test("start wave brings the critters, one wave at a time, and 2x runs the game twice as fast", async ({ page }) => {
  await seed(page, allOpen());
  await page.goto("/");
  await openMap(page, "long-bend");
  await buildAt(page, 0, "splash");
  await expect(page.locator("#go")).toBeEnabled();
  await page.locator("#go").click();
  await expect(page.locator("#wave")).toHaveText("wave 1 of 6");
  await expect(page.locator("#go")).toBeDisabled();
  await expect.poll(async () => (await run(page)).critters).toBeGreaterThan(0);
  const slow = await stepsIn(page, 1500);
  await page.locator("#fast").click();
  await expect(page.locator("#fast")).toHaveAttribute("aria-pressed", "true");
  const quick = await stepsIn(page, 1500);
  expect(quick / slow).toBeGreaterThan(1.5);
});

test("between waves the label points to the wave coming next, not the one just done", async ({ page }) => {
  await seed(page, { [KEY.run]: almostWon(0, 1) });
  await page.goto("/");
  await page.locator("#play").click();
  await expect(page.locator("#wave")).toHaveText("next: wave 2 of 5");
  await page.locator("#pause").click();
  await expect(page.locator(".card .end-text")).toHaveText("first steps, next: wave 2 of 5");
  await page.locator("#resume").click();
  await page.locator("#go").click();
  await expect(page.locator("#wave")).toHaveText("wave 2 of 5");
});

test("the menu's keep playing note follows the game: after a wave, and during the next", async ({ page }) => {
  await seed(page, { [KEY.run]: almostWon(0, 1) });
  await page.goto("/");
  await expect(page.locator("#play")).toContainText("first steps, wave 1 of 5");
  await page.locator("#play").click();
  await expect(page.locator("#wave")).toHaveText("next: wave 2 of 5");
  await page.locator("#pause").click();
  await page.locator("#maps").click();
  await expect(page.locator("#play")).toContainText("first steps, next: wave 2 of 5");
  await page.locator("#play").click();
  await page.locator("#go").click();
  await expect(page.locator("#wave")).toHaveText("wave 2 of 5");
  await page.locator("#pause").click();
  await page.locator("#maps").click();
  await expect(page.locator("#play")).toContainText("first steps, wave 2 of 5");
});

test("pause holds the game still, and it carries on after", async ({ page }) => {
  await seed(page);
  await page.goto("/");
  await openMap(page, "first-steps");
  await page.locator("#go").click();
  await page.locator("#pause").click();
  await expect(page.getByRole("heading", { name: "paused" })).toBeVisible();
  expect(await stepsIn(page, 600)).toBe(0);
  await page.locator("#resume").click();
  expect(await stepsIn(page, 600)).toBeGreaterThan(5);
});

test("the last critter shooed wins the map: stars, a saved best, and the next map opens", async ({ page }) => {
  await seed(page, { [KEY.run]: almostWon(0) });
  await page.goto("/");
  await expect(page.locator("#play")).toContainText("keep playing");
  await page.locator("#play").click();
  await expect(page.getByRole("heading", { name: "hooray!" })).toBeVisible();
  await expect(page.locator(".big-stars")).toHaveAttribute("aria-label", "3 of 3 stars");
  expect((await state(page)).stars).toEqual({ "first-steps": 3 });
  expect(await page.evaluate((k) => localStorage.getItem(k), KEY.run)).toBeNull();
  await page.locator("#maps").click();
  await expect(page.locator('[data-map="long-bend"]')).toBeEnabled();
  await expect(page.locator('[data-map="zigzag"]')).toBeDisabled();
  await page.reload();
  await expect(page.locator('[data-map="first-steps"]')).toHaveAttribute("aria-label", "first steps, 3 of 3 stars");
  await expect(page.locator("#play")).toContainText("the long bend");
});

for (const [name, viewport] of Object.entries(PHONES))
  test.describe(name, () => {
    test.use({ viewport });
    test("a wave that cost snacks ends with a kind word and the count, all of it on screen", async ({ page }) => {
      await seed(page, { [KEY.run]: almostLost(0, 10) }, { skin: "space" });
      await page.goto("/");
      await page.locator("#play").click();
      const toast = page.locator(".toast");
      await expect(toast).toHaveText("phew! 1 star snack got nibbled. +17 coins");
      expect((await run(page)).snacks).toBe(9);
      // the whole call, both lines of it, inside the stage that clips it
      const inside = async () => {
        const t = await toast.boundingBox(), s = await page.locator(".stage").boundingBox();
        return { left: Math.round(t.x - s.x), right: Math.round(s.x + s.width - t.x - t.width), top: Math.round(t.y - s.y), bottom: Math.round(s.y + s.height - t.y - t.height) };
      };
      await expect.poll(async () => Object.entries(await inside()).filter(([, gap]) => gap < 0)).toEqual([]);
    });
  });

test.describe("phone portrait", () => {
  test.use({ viewport: SIZES["phone portrait"] });
  test("a two line call stays up longer than a short one, long enough to read, then goes", async ({ page }) => {
    await seed(page, { [KEY.run]: almostLost(0, 10) }, { skin: "space" });
    await page.goto("/");
    await page.locator("#play").click();
    const toast = page.locator(".toast");
    await expect(toast).toHaveText("phew! 1 star snack got nibbled. +17 coins");
    // a short call is gone after 1.8s; this one is still there well after that
    await page.waitForTimeout(2400);
    await expect(toast).toHaveText("phew! 1 star snack got nibbled. +17 coins", { timeout: 100 });
    await expect(toast).toBeHidden({ timeout: 5000 });
  });
  test("a wave with no snack lost is still a hooray", async ({ page }) => {
    await seed(page, { [KEY.run]: almostWon(0, 1) });
    await page.goto("/");
    await page.locator("#play").click();
    await expect(page.locator(".toast")).toHaveText("hooray! +17 coins");
    expect((await run(page)).snacks).toBe(10);
  });
});

test.describe("the end of a wave counts only what that wave took", () => {
  test("a wave that began with 8 of 10 snacks and lost one says one", async ({ page }) => {
    await seed(page, { [KEY.run]: almostLost(0, 8, { wave: 2, waveSnacks: 8 }) });
    await page.goto("/");
    await page.locator("#play").click();
    await expect(page.locator(".toast")).toHaveText("phew! 1 veggie got nibbled. +19 coins");
  });
  test("a clean wave after earlier losses is a hooray", async ({ page }) => {
    await seed(page, { [KEY.run]: almostWon(0, 2, { snacks: 8, waveSnacks: 8 }) });
    await page.goto("/");
    await page.locator("#play").click();
    await expect(page.locator(".toast")).toHaveText("hooray! +19 coins");
  });
  test("a snack lost before a reload still counts when the wave ends", async ({ page }) => {
    await seed(page, { [KEY.run]: almostWon(0, 1, { snacks: 9, waveSnacks: 10 }) });
    await page.goto("/");
    await page.locator("#play").click();
    await expect(page.locator(".toast")).toHaveText("phew! 1 veggie got nibbled. +17 coins");
  });
  test("a snack lost before a trip to the maps still counts when the wave ends", async ({ page }) => {
    // one critter at the door now, and one more in a few seconds that the tower shoos to end the wave
    const w = JSON.parse(almostWon(0, 1));
    const door = JSON.parse(almostLost(0, 10)).critters[0];
    w.critters = [door];
    w.pending = [{ at: 150, kind: "normal", path: 0, hp: 0.5 }];
    await seed(page, { [KEY.run]: JSON.stringify(w) });
    await page.goto("/");
    await page.locator("#play").click();
    await expect.poll(async () => (await run(page)).snacks).toBe(9);
    await page.locator("#pause").click();
    await page.locator("#maps").click();
    await page.locator("#play").click();
    await expect(page.locator(".toast")).toHaveText("phew! 1 veggie got nibbled. +17 coins", { timeout: 30000 });
  });
});

test("running out of snacks ends it kindly, with a try again that starts fresh", async ({ page }) => {
  await seed(page, { [KEY.run]: almostLost(0) });
  await page.goto("/");
  await page.locator("#play").click();
  await expect(page.getByRole("heading", { name: "oh no!" })).toBeVisible();
  await expect(page.locator(".end-text")).toContainText("try again");
  await page.locator("#again").click();
  const fresh = await run(page);
  expect(fresh).toMatchObject({ map: "first-steps", phase: "ready", wave: 0, snacks: 10, towers: [] });
  expect((await state(page)).stars).toEqual({});
});

test("starting over asks first, then puts the map back as it was", async ({ page }) => {
  await seed(page);
  await page.goto("/");
  await openMap(page, "first-steps");
  await buildAt(page, 0, "splash");
  await page.locator("#pause").click();
  await page.locator("#restart").click();
  await expect(page.getByRole("heading", { name: "start over?" })).toBeVisible();
  // the bright button a young player taps first is the safe one
  await expect(page.locator("#close")).toHaveText("keep playing");
  await expect(page.locator("#close")).toHaveClass(/\bprimary\b/);
  await expect(page.locator("#confirm-restart")).toHaveClass(/\bsecondary\b/);
  await expect(page.locator("#confirm-restart")).not.toHaveClass(/\bprimary\b/);
  // it comes first and holds the focus, so a press of enter keeps playing too
  await expect(page.locator("dialog[open] button").first()).toHaveId("close");
  await expect(page.locator("#close")).toBeFocused();
  await page.locator("#close").click();
  await expect(page.getByRole("heading", { name: "paused" })).toBeVisible();
  expect((await run(page)).towers).toHaveLength(1);
  await page.locator("#restart").click();
  await page.locator("#confirm-restart").click();
  expect((await run(page)).towers).toEqual([]);
  expect((await run(page)).coins).toBe(150);
});

test("leaving a game under way for another map asks first", async ({ page }) => {
  await seed(page, { [KEY.progress]: stars({ "first-steps": 2 }) });
  await page.goto("/");
  await openMap(page, "first-steps");
  await buildAt(page, 0, "splash");
  await page.locator("#pause").click();
  await page.locator("#maps").click();
  await page.locator('[data-map="long-bend"]').click();
  await expect(page.getByRole("heading", { name: "play the long bend?" })).toBeVisible();
  await page.locator("#close").click();
  expect((await run(page)).map).toBe("first-steps");
  expect((await run(page)).towers).toHaveLength(1);
  await page.locator("#pause").click();
  await page.locator("#maps").click();
  await page.locator('[data-map="long-bend"]').click();
  await page.locator("#confirm-switch").click();
  expect((await run(page)).map).toBe("long-bend");
});

test("start wave stays off the whole time a wave is walking, and lights again once the board is clear", async ({ page }) => {
  await seed(page);
  await page.goto("/");
  await openMap(page, "first-steps");
  await buildAt(page, 0, "zap");
  await buildAt(page, 2, "splash");
  await page.locator("#go").click();
  await page.locator("#fast").click();
  // every critter of the wave is out and some are still walking: the button must not invite a tap
  await expect.poll(async () => { const r = await run(page); return (r.pending ?? 0) === 0 && r.critters > 0; }, { timeout: 20000 }).toBe(true);
  await expect(page.locator("#go")).toBeDisabled();
  // critters on the board and the button, read in the same moment, every tenth of a second until it clears
  let lit = 0;
  for (;;) {
    const now = await page.evaluate(() => ({ walking: window.__game.state().run.critters, lit: !document.querySelector("#go").disabled }));
    if (!now.walking) break;
    if (now.lit) lit++;
    await page.waitForTimeout(100);
  }
  expect(lit).toBe(0);
  await expect(page.locator("#go")).toBeEnabled({ timeout: 2000 });
});

test("selling is never one stray tap: a tap anywhere else takes the question back", async ({ page }) => {
  await seed(page);
  await page.goto("/");
  await openMap(page, "first-steps");
  await buildAt(page, 1, "splash");
  await page.locator('[data-spot="1"]').click();
  await page.locator("#sell").click();
  await expect(page.locator("#sell")).toHaveAttribute("aria-label", /yes, sell/);
  await page.locator("#upgrade").click();
  await expect(page.locator("#sell")).toHaveAttribute("aria-label", /^sell it/);
  await page.locator("#sell").click();
  const box = await page.locator(".stage").boundingBox();
  await page.mouse.click(box.x + 8, box.y + box.height / 2);
  await page.locator('[data-spot="1"]').click();
  await page.locator("#sell").click();
  expect((await run(page)).towers).toHaveLength(1);
});

test("a hidden page does not move the game on", async ({ page }) => {
  await seed(page);
  await page.goto("/");
  await openMap(page, "first-steps");
  await page.locator("#go").click();
  const hide = (hidden) =>
    page.evaluate((h) => {
      Object.defineProperty(document, "hidden", { configurable: true, get: () => h });
      Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (h ? "hidden" : "visible") });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  await hide(true);
  expect(await stepsIn(page, 600)).toBe(0);
  await hide(false);
  expect(await stepsIn(page, 600)).toBeGreaterThan(5);
});
