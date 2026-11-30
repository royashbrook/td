// paints a skin's sprites. a sprite is data in a 100 unit box; this turns it into canvas paths once
// and moves the pieces that say how they move.
import type { Layer, Sprite } from "../skins/types.ts";

const paths = new WeakMap<Layer, Path2D>();
const pathOf = (l: Layer) => {
  let p = paths.get(l);
  if (!p) paths.set(l, (p = new Path2D(l.d)));
  return p;
};

export interface PaintOpts {
  /** seconds, for the pieces that move */
  t?: number;
  /** which way a tower looks, radians, 0 is to the right */
  aim?: number;
  level?: number;
  /** face left */
  flip?: boolean;
  alpha?: number;
  /** reduced motion: nothing moves but what has to */
  calm?: boolean;
  /** a little squash, 0 to 1 */
  squash?: number;
  /** a different phase for each one, so a crowd does not move as one */
  phase?: number;
}

export function paintSprite(ctx: CanvasRenderingContext2D, sprite: Sprite, x: number, y: number, size: number, o: PaintOpts = {}) {
  const t = (o.t ?? 0) + (o.phase ?? 0);
  ctx.save();
  ctx.translate(x, y);
  const k = size / 100;
  const squash = o.squash ?? 0;
  ctx.scale(k * (o.flip ? -1 : 1) * (1 + squash * 0.08), k * (1 - squash * 0.1));
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const base = o.alpha ?? 1;
  for (const l of sprite.layers) {
    if (l.from !== undefined && (o.level ?? 0) < l.from) continue;
    ctx.save();
    const [px, py] = l.pivot ?? [0, 0];
    const move = l.move;
    if (move === "aim") {
      // the art faces right; a flipped sprite still aims at the world
      const a = o.aim ?? -Math.PI / 2;
      ctx.translate(px, py);
      ctx.rotate(o.flip ? Math.PI - a : a);
      ctx.translate(-px, -py);
    } else if (move && !o.calm) {
      ctx.translate(px, py);
      if (move === "spin") ctx.rotate(t * 1.3);
      else if (move === "sway") ctx.rotate(Math.sin(t * 4) * 0.14);
      else if (move === "bob") ctx.translate(0, Math.sin(t * 8) * 2.5);
      else if (move === "flap") ctx.scale(1, 0.55 + 0.45 * Math.abs(Math.sin(t * 12)));
      else if (move === "pulse") {
        const s = 1 + 0.12 * Math.sin(t * 5);
        ctx.scale(s, s);
      }
      ctx.translate(-px, -py);
    }
    ctx.globalAlpha = base * (l.alpha ?? 1);
    const p = pathOf(l);
    if (l.fill) {
      ctx.fillStyle = l.fill;
      ctx.fill(p);
    }
    if (l.stroke) {
      ctx.strokeStyle = l.stroke;
      ctx.lineWidth = l.width ?? 3;
      ctx.stroke(p);
    }
    ctx.restore();
  }
  ctx.restore();
}

/** a sprite fitted into a small canvas, for buttons and pickers */
export function paintIcon(canvas: HTMLCanvasElement, sprite: Sprite, level = 0, pad = 0.06) {
  const dpr = Math.min(3, globalThis.devicePixelRatio || 1);
  const w = canvas.clientWidth || canvas.width, h = canvas.clientHeight || canvas.height;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  const size = Math.min(w, h) * (1 - pad * 2);
  paintSprite(ctx, sprite, w / 2, h / 2, size, { level, calm: true, aim: -Math.PI / 4 });
}
