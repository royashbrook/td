// little pictures for the menu: a map as it looks in a skin, and a skin's own card.
import type { MapDef } from "../engine/types.ts";
import type { Skin } from "../skins/types.ts";
import { paintSprite } from "./paint.ts";
import { layoutFor, paintBoard } from "./scene.ts";

function fit(canvas: HTMLCanvasElement) {
  const dpr = Math.min(2, globalThis.devicePixelRatio || 1);
  const w = canvas.clientWidth || 120, h = canvas.clientHeight || 120;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext("2d");
  ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { ctx, w, h };
}

export function paintMap(canvas: HTMLCanvasElement, map: MapDef, skin: Skin) {
  const { ctx, w, h } = fit(canvas);
  if (!ctx) return;
  paintBoard(ctx, map, skin, layoutFor(w, h, 0), { spots: true, home: true });
}

export function paintSkinCard(canvas: HTMLCanvasElement, skin: Skin) {
  const { ctx, w, h } = fit(canvas);
  if (!ctx) return;
  ctx.fillStyle = skin.ground.base;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = skin.road.edge;
  ctx.fillRect(0, h * 0.58, w, h * 0.3);
  ctx.fillStyle = skin.road.fill;
  ctx.fillRect(0, h * 0.62, w, h * 0.22);
  const u = Math.min(w / 3, h * 0.9);
  paintSprite(ctx, skin.towers.splash, w * 0.22, h * 0.42, u * 0.95, { calm: true, aim: 0, level: 1 });
  paintSprite(ctx, skin.critters.normal, w * 0.58, h * 0.68, u * 0.8, { calm: true });
  paintSprite(ctx, skin.critters.flyer, w * 0.84, h * 0.34, u * 0.65, { calm: true });
}
