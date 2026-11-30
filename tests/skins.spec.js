import { test, expect } from "./fixtures.js";
import { KEY, buildAt, openMap, seed, stars, state } from "./helpers.js";

/** the shell's structure: every element's tag, id and classes, in order, with no paint in it */
const structure = (page) =>
  page.evaluate(() => [...document.querySelectorAll("#app *, #version")].map((el) => `${el.tagName}#${el.id}.${[...el.classList].sort().join(".")}`).join("\n"));
const tokens = (page) =>
  page.evaluate(() => {
    const s = getComputedStyle(document.documentElement);
    return ["--surface", "--surface-raised", "--ink", "--accent", "--line", "--mark-heart"].map((t) => s.getPropertyValue(t).trim());
  });
/** a short fingerprint of what the board canvas shows */
const boardPaint = (page) =>
  page.evaluate(() => {
    const c = document.querySelector(".stage canvas");
    const data = c.getContext("2d").getImageData(0, 0, c.width, c.height).data;
    let h = 0;
    for (let i = 0; i < data.length; i += 4 * 97) h = (Math.imul(h, 31) + data[i] + data[i + 1] * 3 + data[i + 2] * 7) >>> 0;
    return h;
  });

test("a skin is picked from the menu: only the paint changes, never the structure", async ({ page }) => {
  await seed(page, { [KEY.progress]: stars({ "first-steps": 2 }) });
  await page.goto("/");
  const base = await structure(page);
  const looks = [];
  for (const id of ["garden", "space", "sweets"]) {
    await page.locator(`#skin-${id}`).click();
    await expect(page.locator(`#skin-${id}`)).toHaveAttribute("aria-pressed", "true");
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe(id);
    expect(await structure(page)).toBe(base);
    looks.push(await tokens(page));
  }
  // every theme repaints the shell, and none touches the maker's heart
  expect(new Set(looks.map((l) => l.slice(0, 5).join())).size).toBe(3);
  expect(new Set(looks.map((l) => l[5])).size).toBe(1);
});

test("the board is drawn in the skin's own art, with its own names, and the game does not change", async ({ page }) => {
  await seed(page, {}, { skin: "garden" });
  await page.goto("/");
  await openMap(page, "first-steps");
  await buildAt(page, 0, "splash");
  await page.waitForTimeout(200);
  const garden = await boardPaint(page);
  await expect(page.locator('[data-spot="0"]')).toHaveAttribute("aria-label", "sprinkler, level 1");
  const before = (await state(page)).run;
  await page.locator("#pause").click();
  await page.locator("#maps").click();
  await page.locator("#skin-space").click();
  await page.locator("#play").click();
  await page.waitForTimeout(200);
  expect(await boardPaint(page)).not.toBe(garden);
  await expect(page.locator('[data-spot="0"]')).toHaveAttribute("aria-label", "bubble cannon, level 1");
  await expect(page.locator("#snacks")).toHaveAttribute("aria-label", "10 star snacks left");
  const after = (await state(page)).run;
  expect(after.towers).toEqual(before.towers);
  expect(after.coins).toBe(before.coins);
});

test("progress is the same in every skin, and the skin is remembered", async ({ page }) => {
  await seed(page, { [KEY.progress]: stars({ "first-steps": 3, "long-bend": 1 }) });
  await page.goto("/");
  for (const id of ["sweets", "space", "garden", "sweets"]) {
    await page.locator(`#skin-${id}`).click();
    await expect(page.locator('[data-map="first-steps"]')).toHaveAttribute("aria-label", "first steps, 3 of 3 stars");
    await expect(page.locator('[data-map="long-bend"]')).toHaveAttribute("aria-label", "the long bend, 1 of 3 stars");
    await expect(page.locator('[data-map="zigzag"]')).toBeEnabled();
    await expect(page.locator('[data-map="snail-shell"]')).toBeDisabled();
  }
  await page.reload();
  expect((await state(page)).skin).toBe("sweets");
  await expect(page.locator("#skin-sweets")).toHaveAttribute("aria-pressed", "true");
});
