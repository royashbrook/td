import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { test, expect } from "./fixtures.js";
import { GAME, buildAt, openMap, run, seed } from "./helpers.js";

const ETHOS = "no ads, no lives, no timers, nothing to buy, no accounts, no cookies, nothing sold or shared.";
const freePort = () =>
  new Promise((resolve) => {
    const probe = createServer();
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });

test("the page, the manifest and the about sheet carry the house ethos, word for word", async ({ page }) => {
  await seed(page);
  await page.goto("/");
  await expect(page).toHaveTitle(GAME.name);
  await expect(page.locator("meta[name=description]")).toHaveAttribute("content", new RegExp(ETHOS.replaceAll(".", "\\.")));
  const manifest = await (await page.request.get("/manifest.json")).json();
  expect(manifest.description).toContain(ETHOS);
  expect(manifest.name).toBe(GAME.name);
  expect(manifest.orientation).toBe("any");
  await page.locator("#about").click();
  await expect(page.locator(".sheet-title")).toHaveText(GAME.name);
  await expect(page.locator(".ethos")).toHaveText(ETHOS);
  await expect(page.locator(".maker-mark")).toContainText("made with love by");
  await expect(page.locator(".maker-mark a")).toHaveCount(3);
});

test("the build is on screen and matches what was served", async ({ page }) => {
  await seed(page);
  await page.goto("/");
  const served = await (await page.request.get("/version.json")).json();
  await expect(page.locator("#version")).toHaveText(`v${served.version}`);
  await expect(page.locator("meta[name=build]")).toHaveAttribute("content", served.build);
  await page.locator("#about").click();
  await expect(page.locator(".version")).toContainText(served.build);
});

test("how to play opens in the app and names the towers of the skin in use", async ({ page }) => {
  await seed(page, {}, { skin: "space" });
  await page.goto("/");
  await page.locator("#howto").click();
  await expect(page.getByRole("heading", { name: "how to play" })).toBeVisible();
  await expect(page.locator(".howto")).toContainText("moon base");
  await expect(page.locator(".guide")).toContainText("bubble cannon");
  await page.locator("#close").click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("escape closes a sheet", async ({ page }) => {
  await seed(page);
  await page.goto("/");
  await page.locator("#about").click();
  await expect(page.locator("dialog[open]")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
});

test("the game runs on the live content security policy with nothing refused", async ({ page }) => {
  const refused = [];
  page.on("console", (m) => { if (/content security policy|refused to/i.test(m.text()) || m.type() === "error") refused.push(m.text()); });
  page.on("pageerror", (e) => refused.push(String(e)));
  await seed(page, {}, { sound: true, music: true });
  await page.goto("/");
  await openMap(page, "first-steps");
  await buildAt(page, 0, "splash");
  await page.locator("#go").click();
  await page.locator("#fast").click();
  await expect.poll(async () => (await run(page)).critters).toBeGreaterThan(0);
  await page.locator("#pause").click();
  await page.locator("#maps").click();
  await page.locator("#skin-sweets").click();
  await page.locator("#play").click();
  await expect(page.locator(".play")).toBeVisible();
  expect(refused).toEqual([]);
});

test("sound and music remember their settings, and the test run makes no noise", async ({ page }) => {
  await seed(page, {}, { sound: true, music: true });
  await page.goto("/");
  await page.locator("#about").click();
  await expect(page.locator("#sound")).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("#music")).toHaveAttribute("aria-checked", "true");
  await page.locator("#sound").click();
  await page.locator("#music").click();
  await expect(page.locator("#sound")).toHaveAttribute("aria-checked", "false");
  await page.reload();
  await page.locator("#about").click();
  await expect(page.locator("#sound")).toHaveText("sound: off");
  await expect(page.locator("#music")).toHaveText("music: off");
  expect(await page.evaluate(() => window.__quiet?.loud ?? 0)).toBe(0);
});

test("the game makes its sounds and its tune through the silent output", async ({ page }) => {
  await seed(page, {}, { sound: true, music: true });
  await page.goto("/");
  await openMap(page, "first-steps");
  await buildAt(page, 0, "zap");
  await page.locator("#go").click();
  await page.waitForTimeout(600);
  const q = await page.evaluate(() => window.__quiet);
  expect(q.through).toBeGreaterThan(0);
  expect(q.loud).toBe(0);
});

test("with sound and music off, no audio is made at all", async ({ page }) => {
  await seed(page);
  await page.goto("/");
  await openMap(page, "first-steps");
  await buildAt(page, 0, "zap");
  await page.locator("#go").click();
  await page.waitForTimeout(600);
  const q = await page.evaluate(() => window.__quiet);
  expect(q.through).toBe(0);
  expect(q.loud).toBe(0);
});

// the host adds its cookieless page-speed beacon on the live site. the house standard allows that one
// service, so its two hosts are the only ones a request may go to besides this origin
const BEACON = new Set(["static.cloudflareinsights.com", "cloudflareinsights.com"]);

test("no cookies, and every request stays on this origin or the allowed beacon", async ({ page, context }) => {
  const away = [];
  page.on("request", (r) => {
    if (r.url().startsWith("data:") || BEACON.has(new URL(r.url()).hostname)) return;
    if (new URL(r.url()).origin !== new URL(page.url() === "about:blank" ? r.url() : page.url()).origin) away.push(r.url());
  });
  await seed(page, {}, { sound: true, music: true });
  await page.goto("/");
  await openMap(page, "first-steps");
  await buildAt(page, 0, "splash");
  await page.locator("#go").click();
  await page.locator("#fast").click();
  await expect.poll(async () => (await run(page)).critters, { timeout: 15000 }).toBeGreaterThan(0);
  expect(away).toEqual([]);
  expect(await context.cookies()).toEqual([]);
});

test.describe("offline and updates", () => {
  // the server is really switched off, on a private port. webkit's emulated offline mode fails the
  // reload inside the automation before the service worker is asked, which would prove nothing
  test("after one visit the game starts and plays with the server gone", async ({ page }) => {
    const port = await freePort();
    const server = spawn(process.execPath, ["scripts/serve.mjs"], { env: { ...process.env, PORT: String(port) }, stdio: "ignore" });
    const gone = new Promise((resolve) => server.once("exit", resolve));
    const url = `http://127.0.0.1:${port}/`;
    try {
      await expect.poll(() => fetch(url).then((r) => r.ok, () => false), { timeout: 10000 }).toBe(true);
      await seed(page);
      await page.goto(url);
      await page.waitForFunction(() => navigator.serviceWorker?.controller != null, null, { timeout: 20000 });
      server.kill();
      await gone;
      await expect.poll(() => fetch(url).then(() => "up", () => "down")).toBe("down");
      await page.reload();
      await openMap(page, "first-steps");
      await buildAt(page, 1, "splash");
      await page.locator("#go").click();
      await expect.poll(async () => (await run(page)).critters).toBeGreaterThan(0);
    } finally {
      server.kill();
    }
  });

  test("check for update says so when this is the newest", async ({ page }) => {
    await seed(page);
    await page.goto("/");
    await page.locator("#about").click();
    await page.getByRole("button", { name: "check for update" }).click();
    await expect(page.locator(".card [role=status]")).toHaveText("you have the newest version");
    await expect(page.locator(".update")).toHaveCount(0);
  });
});

test.describe("with no service worker in the way of the probe", () => {
  test.use({ serviceWorkers: "block" });
  test("a newer build waits for a tap before it loads", async ({ page }) => {
    await page.route((url) => url.searchParams.has("update-probe"), (route) =>
      route.fulfill({ contentType: "text/html", body: '<!doctype html><meta name="build" content="a-newer-build">' }),
    );
    await seed(page);
    await page.goto("/");
    await page.locator("#about").click();
    await page.getByRole("button", { name: "check for update" }).click();
    await expect(page.locator(".card [role=status]")).toHaveText("a new version is ready");
    await page.locator("#close").click();
    await expect(page.locator(".update")).toHaveText("new version, tap to load");
    const build = await page.locator("meta[name=build]").getAttribute("content");
    await page.waitForTimeout(400);
    await expect(page.locator("meta[name=build]")).toHaveAttribute("content", build);
  });
});

test("a tap on about or how to play makes no sound at all, and the tune waits for a game", async ({ page }) => {
  // count every note any page starts, on top of the quiet speakers
  await page.addInitScript(() => {
    window.__notes = 0;
    const start = AudioScheduledSourceNode.prototype.start;
    AudioScheduledSourceNode.prototype.start = function (...args) {
      window.__notes++;
      return start.apply(this, args);
    };
  });
  await seed(page, {}, { sound: true, music: true });
  await page.goto("/");
  await page.locator("#about").click();
  await page.waitForTimeout(800);
  await page.keyboard.press("Escape");
  await page.locator("#howto").click();
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => window.__notes)).toBe(0);
  await page.locator("#close").click();
  await openMap(page, "first-steps");
  await expect.poll(() => page.evaluate(() => window.__notes), { timeout: 5000 }).toBeGreaterThan(0);
  // and it stops behind the pause sheet
  await page.locator("#pause").click();
  await page.waitForTimeout(600);
  const paused = await page.evaluate(() => window.__notes);
  await page.waitForTimeout(800);
  expect(await page.evaluate(() => window.__notes)).toBe(paused);
  expect(await page.evaluate(() => window.__quiet.loud)).toBe(0);
});
