// screenshots of the built game for a person to look at: the menu and a game under way, in every
// skin, on an ipad held both ways. quiet, like the tests.
//   node scripts/shots.mjs [out dir]        default /tmp/jb/shots
import { chromium, webkit } from "@playwright/test";
import { spawn } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import { quiet } from "../tests/fixtures.js";

const game = JSON.parse(await readFile("game.json", "utf8"));
const out = process.argv[2] || "/tmp/jb/shots";
await mkdir(out, { recursive: true });
const port = Number(process.env.PORT || 4538);
const server = spawn(process.execPath, ["scripts/serve.mjs"], { env: { ...process.env, PORT: String(port) }, stdio: "ignore" });
const url = `http://127.0.0.1:${port}/`;
for (let i = 0; i < 50; i++) {
  if (await fetch(url).then((r) => r.ok, () => false)) break;
  await new Promise((r) => setTimeout(r, 100));
}
const SIZES = { portrait: { width: 820, height: 1180 }, landscape: { width: 1180, height: 820 } };
const engine = process.env.ENGINE === "webkit" ? webkit : chromium;
const browser = await engine.launch();
try {
  for (const skin of ["garden", "space", "sweets"])
    for (const [turn, viewport] of Object.entries(SIZES)) {
      const context = await browser.newContext({ viewport, deviceScaleFactor: 1, hasTouch: true, isMobile: false });
      await context.addInitScript(quiet);
      await context.addInitScript(([id, skin]) => {
        if (sessionStorage.getItem("seeded")) return;
        sessionStorage.setItem("seeded", "1");
        localStorage.setItem(`${id}:settings`, JSON.stringify({ v: 1, skin, sound: false, music: false }));
        localStorage.setItem(`${id}:progress`, JSON.stringify({ v: 1, stars: { "first-steps": 3, "long-bend": 2, zigzag: 1 } }));
      }, [game.id, skin]);
      const page = await context.newPage();
      await page.goto(url);
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${out}/${skin}-${turn}-menu.png` });
      await page.locator('[data-map="zigzag"]').click();
      await page.waitForTimeout(300);
      const spots = page.locator(".spot");
      const kinds = ["splash", "slow"];
      for (let i = 0; i < kinds.length; i++) {
        await spots.nth(i).click();
        await page.locator(`#build-${kinds[i]}`).click();
      }
      await page.locator("#go").click();
      await page.locator("#fast").click();
      await page.waitForTimeout(4000);
      await spots.nth(2).click();
      await page.locator("#build-splash").click({ timeout: 20000 });
      await page.locator("#go").click({ timeout: 20000 });
      await page.waitForTimeout(2500);
      await spots.nth(3).click();
      await page.waitForTimeout(150);
      await page.screenshot({ path: `${out}/${skin}-${turn}-play.png` });
      await spots.nth(0).click();
      await page.waitForTimeout(150);
      await page.screenshot({ path: `${out}/${skin}-${turn}-tower.png` });
      await context.close();
    }
} finally {
  await browser.close();
  server.kill();
}
console.log(`shots in ${out}`);
