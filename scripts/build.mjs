import { build } from "vite";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { releaseIdentity } from "./version.mjs";
const game = JSON.parse(await readFile("game.json", "utf8"));
const identity = releaseIdentity(process.cwd(), process.env.RELEASE_BUILD === "1");
async function files(root) {
  const entries = await readdir(root, { withFileTypes: true });
  return (await Promise.all(entries.map((e) => (e.isDirectory() ? files(`${root}/${e.name}`) : `${root}/${e.name}`)))).flat().sort();
}
const hash = createHash("sha256").update(JSON.stringify(identity));
for (const file of [
  ...(await files("src")),
  ...(await files("public")),
  "index.html",
  "game.json",
  "package-lock.json",
  "vite.config.ts",
  "scripts/build.mjs",
  "scripts/version.mjs",
])
  hash.update(file).update(await readFile(file));
const id = hash.digest("hex").slice(0, 12);
process.env.GAME_BUILD = id;
process.env.GAME_VERSION = identity.version;
process.env.GAME_SOURCE = identity.source;
await build();
// Share the game identity with the standalone save tools.
if (!/^[a-z][a-z0-9_]*$/.test(game.id)) throw Error("Invalid game id");
for (const ext of ["html", "js"]) {
  const path = "dist/transfer." + ext;
  const title = ext === "html"
    ? game.name.replaceAll("&", "&amp;").replaceAll("<", "&lt;")
    : JSON.stringify(game.name).slice(1, -1);
  const template = await readFile(path, "utf8");
  await writeFile(path, template.replaceAll("__GAME_ID__", game.id).replaceAll("__GAME_TITLE__", () => title));
}
await writeFile("dist/version.json", JSON.stringify({ ...identity, build: id }));
const assets = [
  "/",
  ...(await files("dist"))
    // the worker, the host config and anything under a dot directory never
    // belong in the shell: one 404 in the list fails the whole install. the
    // share card is for link previews only, the game never shows it
    .filter((f) => !f.endsWith("/sw.js") && !f.endsWith("/_headers") && !f.includes("/.") && f !== "dist/og.png")
    .map((f) => f.slice(4)),
];
const worker = await readFile("dist/sw.js", "utf8");
if (!worker.includes("__SHELL_ASSETS__")) throw Error("Missing worker precache marker");
const completeWorker = worker.replace(/(["'`])__SHELL_ASSETS__\1/, JSON.stringify(JSON.stringify(assets)));
if (completeWorker.includes("__SHELL_ASSETS__")) throw Error("Worker precache substitution failed");
await writeFile("dist/sw.js", completeWorker);
console.log(`built ${game.name} ${identity.version} / ${id}; ${assets.length} precached paths`);
