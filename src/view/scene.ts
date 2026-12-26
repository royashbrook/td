// draws the board: ground, road, home, spots, towers, critters, shots and the sparkles that follow
// them. it reads the world and never changes it. the skin says what everything looks like.
import { CRITTERS, PATH_HALF, SPOT_RADIUS, TOWERS, BOARD } from "../engine/rules.ts";
import { distanceTo, track } from "../engine/path.ts";
import { critterAt, homeOf } from "../engine/sim.ts";
import type { Ev, MapDef, World } from "../engine/types.ts";
import { roll } from "../engine/rng.ts";
import type { Skin } from "../skins/types.ts";
import { paintSprite } from "./paint.ts";

export interface Layout { x: number; y: number; size: number; tile: number }

/** the least room kept round the board, and what the wave message takes under it */
export const PAD = 6;
const CALL = 52;

/**
 * the square board, as big as fits, in the middle. `tray` is room kept free under it: the board sits
 * higher to leave that and the wave message room, and gets smaller only if the tray alone does not fit
 */
export function layoutFor(w: number, h: number, pad = PAD, tray = 0): Layout {
  const size = Math.max(0, Math.min(w - pad * 2, h - pad - Math.max(pad, tray)));
  const y = tray ? Math.max(pad, Math.min((h - size) / 2, h - size - tray - CALL)) : (h - size) / 2;
  return { x: (w - size) / 2, y, size, tile: size / BOARD };
}

function seeded(text: string) {
  let s = 0;
  for (let i = 0; i < text.length; i++) s = (Math.imul(s, 31) + text.charCodeAt(i)) >>> 0;
  return () => {
    const [v, next] = roll(s);
    s = next;
    return v;
  };
}

/** the parts of the board that never change while a map is played */
export function paintBoard(ctx: CanvasRenderingContext2D, map: MapDef, skin: Skin, L: Layout, opts: { spots?: boolean; home?: boolean } = {}) {
  const T = L.tile;
  const X = (x: number) => L.x + x * T, Y = (y: number) => L.y + y * T;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(L.x, L.y, L.size, L.size, Math.min(24, L.size * 0.04));
  ctx.clip();
  ctx.fillStyle = skin.ground.base;
  ctx.fillRect(L.x, L.y, L.size, L.size);

  const tracks = map.paths.map(track);
  const rand = seeded(`${map.id}/${skin.id}`);
  const clear = (x: number, y: number, room: number) =>
    tracks.every((t) => distanceTo(t, { x, y }) > PATH_HALF + room) &&
    map.spots.every((s) => Math.hypot(s.x - x, s.y - y) > SPOT_RADIUS + room) &&
    Math.hypot(homeOf(map).x - x, homeOf(map).y - y) > 1.1 + room;
  for (let i = 0; i < skin.ground.speckleCount; i++) {
    const x = rand() * BOARD, y = rand() * BOARD, c = skin.ground.speckles[Math.floor(rand() * skin.ground.speckles.length)];
    const r = (0.03 + rand() * 0.05) * T;
    if (!clear(x, y, 0.05)) continue;
    ctx.fillStyle = c;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(X(x), Y(y), r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  let placed = 0;
  for (let tries = 0; tries < 400 && placed < skin.ground.decorCount; tries++) {
    const x = 0.4 + rand() * (BOARD - 0.8), y = 0.4 + rand() * (BOARD - 0.8);
    if (!clear(x, y, 0.35)) continue;
    const sprite = skin.ground.decor[Math.floor(rand() * skin.ground.decor.length)];
    paintSprite(ctx, sprite, X(x), Y(y), T * (0.45 + rand() * 0.2), { calm: true });
    placed++;
  }

  // the road: an edge, the road itself, and little dots along it
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (const [color, width] of [[skin.road.edge, PATH_HALF * 2 + 0.14], [skin.road.fill, PATH_HALF * 2]] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width * T;
    for (const path of map.paths) {
      ctx.beginPath();
      path.forEach((p, i) => (i ? ctx.lineTo(X(p.x), Y(p.y)) : ctx.moveTo(X(p.x), Y(p.y))));
      ctx.stroke();
    }
  }
  ctx.fillStyle = skin.road.dots;
  for (const t of tracks)
    for (let d = 0.25; d < t.length; d += 0.7) {
      const i = Math.max(0, t.at.findLastIndex((a) => a <= d));
      const a = t.points[i], b = t.points[i + 1];
      const seg = Math.hypot(b.x - a.x, b.y - a.y) || 1, k = d - t.at[i];
      const x = a.x + ((b.x - a.x) / seg) * k, y = a.y + ((b.y - a.y) / seg) * k;
      ctx.beginPath();
      ctx.arc(X(x), Y(y), T * 0.045, 0, Math.PI * 2);
      ctx.fill();
    }
  // where they come in: two little arrows just inside the edge
  ctx.strokeStyle = skin.road.edge;
  ctx.lineWidth = T * 0.07;
  ctx.globalAlpha = 0.6;
  for (const t of tracks) {
    const a = t.points[0], b = t.points[1];
    const seg = Math.hypot(b.x - a.x, b.y - a.y) || 1, dx = (b.x - a.x) / seg, dy = (b.y - a.y) / seg;
    for (const k of [1.5, 2.1]) {
      const cx = a.x + dx * k, cy = a.y + dy * k, s = 0.18;
      ctx.beginPath();
      ctx.moveTo(X(cx - dx * s - dy * s * 1.4), Y(cy - dy * s + dx * s * 1.4));
      ctx.lineTo(X(cx + dx * s), Y(cy + dy * s));
      ctx.lineTo(X(cx - dx * s + dy * s * 1.4), Y(cy - dy * s - dx * s * 1.4));
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;
  if (opts.spots) for (const s of map.spots) paintSpot(ctx, skin, X(s.x), Y(s.y), T, false);
  if (opts.home) paintSprite(ctx, skin.home, X(homeOf(map).x), Y(homeOf(map).y), T * 1.9, { calm: true });
  ctx.restore();
}

function paintSpot(ctx: CanvasRenderingContext2D, skin: Skin, x: number, y: number, T: number, chosen: boolean) {
  const r = SPOT_RADIUS * T;
  ctx.save();
  ctx.fillStyle = skin.spot.fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.setLineDash([T * 0.09, T * 0.07]);
  ctx.strokeStyle = skin.spot.edge;
  ctx.lineWidth = T * (chosen ? 0.09 : 0.05);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = skin.spot.mark;
  ctx.lineCap = "round";
  ctx.lineWidth = T * 0.07;
  const m = r * 0.38;
  ctx.beginPath();
  ctx.moveTo(x - m, y);
  ctx.lineTo(x + m, y);
  ctx.moveTo(x, y - m);
  ctx.lineTo(x, y + m);
  ctx.stroke();
  ctx.restore();
}

interface Fx { kind: "spark" | "puff" | "coin" | "ring" | "beam" | "splat" | "text"; x: number; y: number; born: number; life: number; vx?: number; vy?: number; r?: number; to?: { x: number; y: number }; color?: string; text?: string }

export interface Pos { x: number; y: number }

export function createScene(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  let skin: Skin | null = null, map: MapDef | null = null;
  let w = 0, h = 0, dpr = 1;
  let L: Layout = layoutFor(0, 0);
  let board: HTMLCanvasElement | null = null;
  const fx: Fx[] = [];
  const facing = new Map<number, boolean>();
  let homeWiggle = -10;

  function rebuild() {
    board = null;
    if (!skin || !map || !w || !h) return;
    board = document.createElement("canvas");
    board.width = Math.round(w * dpr);
    board.height = Math.round(h * dpr);
    const b = board.getContext("2d")!;
    b.setTransform(dpr, 0, 0, dpr, 0, 0);
    paintBoard(b, map, skin, L);
  }

  const X = (x: number) => L.x + x * L.tile, Y = (y: number) => L.y + y * L.tile;

  return {
    get layout() { return L; },
    /** `tray` is the room to keep free under the board, in css px */
    resize(cssW: number, cssH: number, ratio: number, tray = 0) {
      w = cssW;
      h = cssH;
      dpr = ratio;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      L = layoutFor(w, h, PAD, tray);
      rebuild();
    },
    setSkin(next: Skin) {
      if (skin === next) return;
      skin = next;
      rebuild();
    },
    setMap(next: MapDef) {
      if (map === next) return;
      map = next;
      fx.length = 0;
      facing.clear();
      rebuild();
    },
    /** the spot under a finger, generous so a small screen still finds it */
    spotAt(px: number, py: number): number | null {
      if (!map) return null;
      let best: number | null = null, dist = 0.75;
      map.spots.forEach((s, i) => {
        const d = Math.hypot(px - X(s.x), py - Y(s.y)) / L.tile;
        if (d < dist) { dist = d; best = i; }
      });
      return best;
    },
    spotPoint(i: number): Pos | null {
      const s = map?.spots[i];
      return s ? { x: X(s.x), y: Y(s.y) } : null;
    },
    /** sparkles and the like for what just happened */
    happened(events: Ev[], now: number, calm: boolean) {
      if (!skin || !map) return;
      const sparks = calm ? 4 : 10;
      for (const e of events) {
        if (e.t === "poof") {
          fx.push({ kind: "puff", x: e.x, y: e.y, born: now, life: 0.45, r: CRITTERS[e.kind].size });
          for (let i = 0; i < sparks; i++) {
            const a = (i / sparks) * Math.PI * 2 + Math.random() * 0.5, v = calm ? 0.4 : 1.2 + Math.random() * 1.2;
            fx.push({ kind: "spark", x: e.x, y: e.y, born: now, life: 0.6 + Math.random() * 0.3, vx: Math.cos(a) * v, vy: Math.sin(a) * v, color: skin.effects.sparkles[i % skin.effects.sparkles.length] });
          }
          fx.push({ kind: "coin", x: e.x, y: e.y - 0.2, born: now, life: 0.9, text: `+${e.coins}` });
        } else if (e.t === "hit") {
          if (e.area > 0) fx.push({ kind: "ring", x: e.x, y: e.y, born: now, life: 0.35, r: e.area, color: skin.effects.burst });
          else fx.push({ kind: "splat", x: e.x, y: e.y, born: now, life: 0.25, color: skin.effects.sparkles[0] });
        } else if (e.t === "zap") {
          const s = map.spots[e.spot];
          fx.push({ kind: "beam", x: s.x, y: s.y - 0.3, to: { x: e.x, y: e.y }, born: now, life: 0.12, color: skin.effects.zap });
        } else if (e.t === "pulse") {
          const s = map.spots[e.spot];
          fx.push({ kind: "ring", x: s.x, y: s.y, born: now, life: 0.5, r: e.r, color: skin.effects.pulse });
        } else if (e.t === "snack") {
          homeWiggle = now;
          fx.push({ kind: "text", x: e.x, y: e.y - 0.9, born: now, life: 1.1, text: "-1", color: skin.effects.ink });
        }
      }
      if (fx.length > 600) fx.splice(0, fx.length - 600);
    },
    render(world: World, prev: Map<number, Pos>, alpha: number, now: number, selected: number | null, calm: boolean) {
      if (!skin || !map) return;
      const T = L.tile;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (board) ctx.drawImage(board, 0, 0, w, h);
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(L.x, L.y, L.size, L.size, Math.min(24, L.size * 0.04));
      ctx.clip();

      // spots, with the chosen one marked, and its tower's reach
      map.spots.forEach((s, i) => {
        if (!world.towers.some((t) => t.spot === i)) paintSpot(ctx, skin!, X(s.x), Y(s.y), T, i === selected);
      });
      if (selected !== null) {
        const s = map.spots[selected], t = world.towers.find((x) => x.spot === selected);
        const r = t ? TOWERS[t.kind].range[t.level] : 0;
        if (r) {
          ctx.fillStyle = skin.effects.range;
          ctx.globalAlpha = 0.18;
          ctx.beginPath();
          ctx.arc(X(s.x), Y(s.y), r * T, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 0.7;
          ctx.strokeStyle = skin.effects.range;
          ctx.lineWidth = T * 0.05;
          ctx.setLineDash([T * 0.15, T * 0.1]);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.globalAlpha = 1;
        }
        ctx.strokeStyle = skin.effects.range;
        ctx.lineWidth = T * 0.08;
        ctx.beginPath();
        ctx.arc(X(s.x), Y(s.y), (SPOT_RADIUS + 0.1 + (calm ? 0 : Math.sin(now * 6) * 0.03)) * T, 0, Math.PI * 2);
        ctx.stroke();
      }

      // home, bouncing a little when a snack goes
      const home = homeOf(map);
      const since = now - homeWiggle;
      const wiggle = since < 0.5 && !calm ? Math.sin(since * 40) * (0.5 - since) * 0.12 : 0;
      ctx.save();
      ctx.translate(X(home.x), Y(home.y));
      ctx.rotate(wiggle);
      paintSprite(ctx, skin.home, 0, 0, T * 1.9, { t: now, calm });
      ctx.restore();

      // the shadow under everything that stands or floats, then the things themselves, back to front
      const shadow = (x: number, y: number, rx: number) => {
        ctx.fillStyle = skin!.effects.ink;
        ctx.globalAlpha = 0.16;
        ctx.beginPath();
        ctx.ellipse(x, y, rx, rx * 0.36, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      };
      type Thing = { y: number; draw: () => void };
      const things: Thing[] = [];
      for (const t of world.towers) {
        const s = map.spots[t.spot];
        const squash = world.step - t.fired < 4 ? 1 - (world.step - t.fired) / 4 : 0;
        things.push({
          y: s.y,
          draw: () => {
            const x = X(s.x), y = Y(s.y);
            shadow(x, y + T * 0.3, T * 0.36);
            paintSprite(ctx, skin!.towers[t.kind], x, y - T * 0.1, T * (1.28 + t.level * 0.06), { t: now, aim: t.aim, level: t.level, calm, squash });
            // the level, as pips anyone can count
            for (let i = 0; i < 3; i++) {
              const px = x + (i - 1) * T * 0.17, py = y + T * 0.43;
              ctx.beginPath();
              ctx.arc(px, py, T * 0.065, 0, Math.PI * 2);
              ctx.fillStyle = i < t.level ? skin!.effects.coin : skin!.effects.meterBack;
              ctx.globalAlpha = i < t.level ? 1 : 0.55;
              ctx.fill();
              ctx.globalAlpha = 1;
              ctx.strokeStyle = skin!.effects.coinEdge;
              ctx.lineWidth = T * 0.025;
              ctx.stroke();
            }
          },
        });
      }
      for (const c of world.critters) {
        const rule = CRITTERS[c.kind];
        const now2 = critterAt(map, c);
        const was = prev.get(c.id);
        const x = was ? was.x + (now2.x - was.x) * alpha : now2.x;
        const y = was ? was.y + (now2.y - was.y) * alpha : now2.y;
        if (now2.dx < -0.1) facing.set(c.id, true);
        else if (now2.dx > 0.1) facing.set(c.id, false);
        things.push({
          y,
          draw: () => {
            const size = rule.size * 2.7 * T;
            const lift = rule.flies ? T * (0.32 + (calm ? 0 : Math.sin(now * 3 + c.id) * 0.05)) : calm ? 0 : Math.abs(Math.sin(now * 7 + c.id)) * T * 0.07;
            shadow(X(x), Y(y) + size * 0.34, size * (rule.flies ? 0.26 : 0.36));
            if (c.slowUntil > world.step) {
              ctx.fillStyle = skin!.effects.pulse;
              ctx.globalAlpha = 0.55;
              ctx.beginPath();
              ctx.ellipse(X(x), Y(y) + size * 0.34, size * 0.45, size * 0.16, 0, 0, Math.PI * 2);
              ctx.fill();
              ctx.globalAlpha = 1;
            }
            paintSprite(ctx, skin!.critters[c.kind], X(x), Y(y) - lift, size, { t: now, flip: facing.get(c.id) ?? false, calm, phase: c.id * 0.37 });
            if (c.hp < c.max) {
              const mw = T * 0.6, mh = T * 0.1, mx = X(x) - mw / 2, my = Y(y) - lift - size * 0.62;
              ctx.fillStyle = skin!.effects.meterBack;
              ctx.globalAlpha = 0.85;
              ctx.beginPath();
              ctx.roundRect(mx, my, mw, mh, mh / 2);
              ctx.fill();
              ctx.globalAlpha = 1;
              ctx.fillStyle = skin!.effects.meter;
              ctx.beginPath();
              ctx.roundRect(mx, my, Math.max(mh, mw * (c.hp / c.max)), mh, mh / 2);
              ctx.fill();
            }
          },
        });
      }
      things.sort((a, b) => a.y - b.y);
      for (const t of things) t.draw();

      for (const s of world.shots) {
        const sprite = s.kind === "pop" ? skin.shots.pop : skin.shots.splash;
        paintSprite(ctx, sprite, X(s.x), Y(s.y) - T * 0.2, T * (s.kind === "pop" ? 0.42 : 0.32), { t: now, calm });
      }

      // sparkles and the rest, fading out
      for (let i = fx.length - 1; i >= 0; i--) {
        const f = fx[i], age = now - f.born;
        if (age > f.life || age < 0) { fx.splice(i, 1); continue; }
        const k = age / f.life;
        ctx.globalAlpha = 1 - k;
        if (f.kind === "spark") {
          const x = X(f.x + (f.vx ?? 0) * age * 0.6), y = Y(f.y + (f.vy ?? 0) * age * 0.6 - 0.25);
          star(ctx, x, y, T * 0.11 * (1 - k * 0.5), f.color!);
        } else if (f.kind === "puff") {
          ctx.fillStyle = skin.effects.burst;
          ctx.beginPath();
          ctx.arc(X(f.x), Y(f.y) - T * 0.2, T * (f.r ?? 0.3) * (1 + k * 1.4), 0, Math.PI * 2);
          ctx.fill();
        } else if (f.kind === "ring") {
          ctx.strokeStyle = f.color!;
          ctx.lineWidth = T * 0.12 * (1 - k);
          ctx.globalAlpha = (1 - k) * 0.7;
          ctx.beginPath();
          ctx.arc(X(f.x), Y(f.y), T * (f.r ?? 1) * (0.3 + 0.7 * k), 0, Math.PI * 2);
          ctx.stroke();
        } else if (f.kind === "splat") {
          ctx.fillStyle = f.color!;
          for (let j = 0; j < 5; j++) {
            const a = (j / 5) * Math.PI * 2;
            ctx.beginPath();
            ctx.arc(X(f.x) + Math.cos(a) * T * 0.2 * k, Y(f.y) - T * 0.2 + Math.sin(a) * T * 0.2 * k, T * 0.05, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (f.kind === "beam" && f.to) {
          ctx.strokeStyle = f.color!;
          ctx.lineWidth = T * 0.07;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(X(f.x), Y(f.y));
          ctx.lineTo(X(f.to.x), Y(f.to.y) - T * 0.2);
          ctx.stroke();
          star(ctx, X(f.to.x), Y(f.to.y) - T * 0.2, T * 0.13, f.color!);
        } else if (f.kind === "coin" || f.kind === "text") {
          const x = X(f.x), y = Y(f.y) - (calm ? 0 : k * T * 0.6);
          if (f.kind === "coin") {
            ctx.fillStyle = skin.effects.coin;
            ctx.strokeStyle = skin.effects.coinEdge;
            ctx.lineWidth = T * 0.04;
            ctx.beginPath();
            ctx.arc(x - T * 0.16, y, T * 0.12, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
          ctx.font = `800 ${Math.round(T * 0.3)}px ui-rounded, system-ui, sans-serif`;
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.lineWidth = T * 0.08;
          ctx.strokeStyle = skin.effects.meterBack;
          ctx.strokeText(f.text ?? "", x, y);
          ctx.fillStyle = f.color ?? skin.effects.ink;
          ctx.fillText(f.text ?? "", x, y);
        }
        ctx.globalAlpha = 1;
      }
      ctx.restore();
    },
  };
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 4, k = i % 2 ? r * 0.38 : r;
    ctx.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k);
  }
  ctx.closePath();
  ctx.fill();
}

export type Scene = ReturnType<typeof createScene>;
