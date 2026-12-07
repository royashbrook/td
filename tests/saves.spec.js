import { test, expect } from "./fixtures.js";
import { KEY, allOpen, almostWon, buildAt, openMap, run, seed, state, stars } from "./helpers.js";

const read = (page, key) => page.evaluate((k) => localStorage.getItem(k), key);

test("a game under way comes back after a reload, just as it was", async ({ page }) => {
  await seed(page, allOpen());
  await page.goto("/");
  await openMap(page, "long-bend");
  await buildAt(page, 1, "zap");
  await buildAt(page, 2, "splash");
  await page.locator("#go").click();
  await expect.poll(async () => (await run(page)).critters).toBeGreaterThan(0);
  await page.locator("#pause").click();
  const before = await run(page);
  await page.reload();
  await expect(page.locator("#play")).toContainText("keep playing");
  await expect(page.locator("#play")).toContainText("the long bend, wave 1 of 6");
  await page.locator("#play").click();
  const after = await run(page);
  expect(after.towers).toEqual(before.towers);
  expect(after.coins).toBe(before.coins);
  expect(after.wave).toBe(1);
  expect(after.step).toBeGreaterThanOrEqual(before.step);
});

test("an unreadable save is kept aside under its own key, said so, and never written over", async ({ page }) => {
  const broken = '{"v":1,"stars":{"first-steps":"lots"}}';
  await seed(page, { [KEY.progress]: broken, [KEY.run]: almostWon(0) });
  await page.goto("/");
  await expect(page.locator(".note")).toContainText("kept safe");
  expect(await read(page, `${KEY.kept}progress`)).toBe(broken);
  // win a map, which writes progress: the kept copy stays exactly as it was
  await page.locator("#play").click();
  await expect(page.getByRole("heading", { name: "hooray!" })).toBeVisible();
  expect(JSON.parse(await read(page, KEY.progress))).toEqual({ v: 1, stars: { "first-steps": 3 } });
  expect(await read(page, `${KEY.kept}progress`)).toBe(broken);
  // and another broken save later goes to a key of its own
  await page.evaluate((k) => localStorage.setItem(k, "also broken"), KEY.progress);
  await page.reload();
  expect(await read(page, `${KEY.kept}progress`)).toBe(broken);
  expect(await read(page, `${KEY.kept}progress:2`)).toBe("also broken");
});

test("with no store at all the game still plays, and says it is not saving", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { get() { throw new Error("no store here"); } });
  });
  await page.goto("/");
  await expect(page.locator(".note")).toContainText("not being saved");
  await openMap(page, "first-steps");
  await buildAt(page, 0, "splash");
  await page.locator("#go").click();
  await expect.poll(async () => (await run(page)).critters).toBeGreaterThan(0);
  expect((await state(page)).saving).toBe(false);
});

test("stars and settings stay after a reload, and a finished game is not offered again", async ({ page }) => {
  await seed(page, { [KEY.progress]: stars({ "first-steps": 1 }), [KEY.run]: almostWon(1) });
  await page.goto("/");
  await page.locator("#play").click();
  await expect(page.getByRole("heading", { name: "hooray!" })).toBeVisible();
  await page.reload();
  expect((await state(page)).stars).toEqual({ "first-steps": 1, "long-bend": 3 });
  await expect(page.locator("#play")).not.toContainText("keep playing");
  await expect(page.locator("#play")).toContainText("zigzag");
});

test("a game saved on a map that has since changed starts fresh, kindly, and the stars stay", async ({ page }) => {
  const old = JSON.parse(almostWon(2));
  old.layout = "an-older-layout";
  await seed(page, { ...allOpen(), [KEY.run]: JSON.stringify(old) });
  await page.goto("/");
  await expect(page.locator(".note")).toContainText("a map changed in an update");
  await expect(page.locator(".note")).toContainText("your stars are safe");
  await expect(page.locator("#play")).not.toContainText("keep playing");
  expect((await state(page)).stars["first-steps"]).toBe(1);
  expect((await state(page)).run).toBeNull();
  expect(JSON.parse(await read(page, `${KEY.kept}run`)).layout).toBe("an-older-layout");
});
