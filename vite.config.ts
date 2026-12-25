import { defineConfig } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { readFileSync } from "node:fs";

// the game's name and promise live in game.json and nowhere else: the page, the manifest, the
// worker's cache name and the storage keys all read it from there
const game = JSON.parse(readFileSync("game.json", "utf8")) as { id: string; name: string; host: string; about: string };
const ETHOS = "no ads, no lives, no timers, nothing to buy, no accounts, no cookies, nothing sold or shared.";
const description = `${game.name}: ${game.about} ${ETHOS}`;
const SURFACE = "#f1f8e6";
const manifest = {
  id: "/",
  name: game.name,
  short_name: game.name,
  description,
  start_url: "/",
  scope: "/",
  display: "standalone",
  orientation: "any",
  background_color: SURFACE,
  theme_color: SURFACE,
  categories: ["games", "kids"],
  icons: [
    { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
    { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],
};

export default defineConfig({
  plugins: [
    svelte(),
    {
      name: "game-identity",
      transformIndexHtml: (html) =>
        html
          .replaceAll("%GAME_BUILD%", process.env.GAME_BUILD || "development")
          .replaceAll("%GAME_NAME%", game.name)
          .replaceAll("%GAME_HOST%", game.host)
          .replaceAll("%GAME_DESCRIPTION%", description)
          .replaceAll("%GAME_SURFACE%", SURFACE),
      generateBundle() {
        this.emitFile({ type: "asset", fileName: "manifest.json", source: JSON.stringify(manifest) });
      },
      configureServer(server) {
        server.middlewares.use("/manifest.json", (_req, res) => {
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify(manifest));
        });
      },
    },
  ],
  define: {
    __GAME_ID__: JSON.stringify(game.id),
    __APP_VERSION__: JSON.stringify(process.env.GAME_VERSION || "development"),
    __BUILD_ID__: JSON.stringify(process.env.GAME_BUILD || "development"),
    __SOURCE_SHA__: JSON.stringify(process.env.GAME_SOURCE || "development"),
  },
  server: { host: "127.0.0.1", port: 4537, strictPort: true },
  build: {
    target: "es2022",
    license: { fileName: "licenses.md" },
    rolldownOptions: {
      preserveEntrySignatures: "strict",
      input: { app: "index.html", sw: "src/sw.ts" },
      output: {
        entryFileNames: (chunk) => (chunk.name === "sw" ? "[name].js" : "assets/[name]-[hash].js"),
        postBanner: "/* Bundled dependency licenses: /licenses.md */",
      },
    },
  },
});
