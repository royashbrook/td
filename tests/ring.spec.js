import { test, expect } from "./fixtures.js";
import { MAPS } from "../src/content/maps.ts";
import { SIZES, allOpen, openMap, run, seed } from "./helpers.js";

/** every way the open ring could catch a finger meant for something else */
const clashes = (page) =>
  page.evaluate(() => {
    const circle = (el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2, r: Math.min(r.width, r.height) / 2, box: r };
    };
    const ring = [...document.querySelectorAll(".ring-btn")].map(circle);
    const others = [...document.querySelectorAll('.spot[aria-expanded="false"]')].map((el) => ({ ...circle(el), id: el.dataset.spot }));
    const own = circle(document.querySelector('.spot[aria-expanded="true"]'));
    const solid = [...document.querySelectorAll(".hud, .controls")].map((el) => el.getBoundingClientRect());
    const out = [];
    ring.forEach((b, i) => {
      for (const o of others) if (Math.hypot(b.x - o.x, b.y - o.y) < b.r + o.r) out.push(`ring ${i} over spot ${o.id}`);
      if (Math.hypot(b.x - own.x, b.y - own.y) < b.r + own.r) out.push(`ring ${i} over its own spot`);
      for (const s of solid)
        if (b.box.left < s.right && b.box.right > s.left && b.box.top < s.bottom && b.box.bottom > s.top) out.push(`ring ${i} over the counters or controls`);
      if (b.box.left < 0 || b.box.top < 0 || b.box.right > innerWidth || b.box.bottom > innerHeight) out.push(`ring ${i} off screen`);
      ring.forEach((c, j) => j > i && Math.hypot(b.x - c.x, b.y - c.y) < b.r + c.r && out.push(`ring ${i} over ring ${j}`));
    });
    return out;
  });

for (const name of ["ipad portrait", "ipad landscape"])
  test.describe(name, () => {
    test.use({ viewport: SIZES[name] });
    test("the ring round every spot on every map sits clear of every other spot, the counters and the controls", async ({ page }) => {
      test.setTimeout(240000);
      await seed(page, allOpen());
      await page.goto("/");
      const found = [];
      for (const map of MAPS) {
        await openMap(page, map.id);
        expect((await run(page)).map).toBe(map.id);
        for (let i = 0; i < map.spots.length; i++) {
          await page.locator(`[data-spot="${i}"]`).click();
          await expect(page.locator(".ring-btn")).toHaveCount(4);
          for (const c of await clashes(page)) found.push(`${map.id} spot ${i}: ${c}`);
          await page.locator(`[data-spot="${i}"]`).click();
          await expect(page.locator(".ring-btn")).toHaveCount(0);
        }
        await page.locator("#pause").click();
        await page.locator("#maps").click();
      }
      expect(found).toEqual([]);
    });
  });
