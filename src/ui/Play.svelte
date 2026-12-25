<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import type { MapInfo } from "../content/maps.ts";
  import { DT, MAX_LEVEL, SPOT_SPACING, TOWERS } from "../engine/rules.ts";
  import { build, canStartWave, critterAt, ended, refundOf, sell, startWave, step, towerAt, upgrade, upgradeCost } from "../engine/sim.ts";
  import { TOWER_KINDS, type Ev, type TowerKind, type World } from "../engine/types.ts";
  import type { Sound } from "../lib/sound.ts";
  import type { Skin } from "../skins/types.ts";
  import { paintIcon } from "../view/paint.ts";
  import { createScene, type Pos, type Scene } from "../view/scene.ts";
  import Art from "./Art.svelte";
  import { ICONS } from "./icons.ts";
  import { toastTime, waveDone, waveLabel } from "./words.ts";

  let {
    world, map, skin, sound, paused, calm, fast = $bindable(false), onSave, onEnd, onPause,
  }: {
    world: World;
    map: MapInfo;
    skin: Skin;
    sound: Sound;
    paused: boolean;
    calm: boolean;
    fast?: boolean;
    onSave: () => void;
    onEnd: (phase: "won" | "lost") => void;
    onPause: () => void;
  } = $props();

  let stage = $state<HTMLDivElement>();
  let canvas = $state<HTMLCanvasElement>();
  let scene: Scene | null = null;
  let size = $state({ w: 0, h: 0, tile: 0, cx: 0, cy: 0, top: 0, bottom: 0 });
  let spots = $state<Pos[]>([]);
  let selected = $state<number | null>(null);
  let hud = $state({ coins: 0, snacks: 0, wave: 0, phase: "ready", canStart: false, towers: 0, levels: "" });
  let toast = $state("");
  let toastTimer: ReturnType<typeof setTimeout> | undefined;

  function syncHud() {
    const levels = world.towers.map((t) => `${t.spot}:${t.kind}:${t.level}`).join(",");
    const canStart = canStartWave(world, map);
    if (hud.coins !== world.coins || hud.snacks !== world.snacks || hud.wave !== world.wave || hud.phase !== world.phase || hud.canStart !== canStart || hud.levels !== levels)
      hud = { coins: world.coins, snacks: world.snacks, wave: world.wave, phase: world.phase, canStart, towers: world.towers.length, levels };
  }
  function say(text: string) {
    toast = text;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (toast = ""), toastTime(text));
  }

  // ------------------------------------------------------------------ what the player does
  function choose(i: number) {
    sound.play("tap");
    selling = false;
    selected = selected === i ? null : i;
  }
  function place(kind: TowerKind) {
    if (selected === null) return;
    if (!build(world, map, selected, kind)) return sound.play("nope");
    sound.play("build");
    selected = null;
    syncHud();
    onSave();
  }
  function better() {
    if (selected === null || !upgrade(world, selected)) return sound.play("nope");
    sound.play("upgrade");
    syncHud();
    onSave();
  }
  /** selling asks once: the first tap says what it would give back, the second sells */
  let selling = $state(false);
  function letGo() {
    if (!selling) {
      sound.play("tap");
      selling = true;
      return;
    }
    selling = false;
    if (selected === null || !sell(world, selected)) return;
    sound.play("sell");
    selected = null;
    syncHud();
    onSave();
  }
  function go() {
    if (!startWave(world, map)) return;
    sound.play("wave");
    selected = null;
    say(`wave ${world.wave}!`);
    syncHud();
    onSave();
  }
  function stageTap(e: MouseEvent) {
    const on = (e.target as HTMLElement).closest("button");
    if (on?.id !== "sell") selling = false;
    if (!on) selected = null;
  }

  // ------------------------------------------------------------------ the loop: real time in, fixed steps out
  const prev = new Map<number, Pos>();
  let raf = 0, last = 0, acc = 0, sinceSave = 0, done = false;
  function handle(events: Ev[], now: number) {
    for (const e of events) {
      if (e.t === "shot" || e.t === "zap") sound.play("shot");
      else if (e.t === "poof") sound.play("poof");
      else if (e.t === "snack") sound.play("snack");
      else if (e.t === "cleared") {
        sound.play("cleared");
        say(waveDone(e.bonus, e.lost, skin.names));
        onSave();
      }
    }
    scene?.happened(events, now, calm);
  }
  function frame(ms: number) {
    const now = ms / 1000;
    const dt = last ? Math.min(0.25, now - last) : 0;
    last = now;
    if (!paused && !document.hidden && !ended(world)) {
      acc += dt * (fast ? 2 : 1);
      let n = 0;
      while (acc >= DT && n < 24) {
        prev.clear();
        for (const c of world.critters) {
          const p = critterAt(map, c);
          prev.set(c.id, { x: p.x, y: p.y });
        }
        handle(step(world, map), now);
        acc -= DT;
        n++;
        if (ended(world)) break;
      }
      if (n >= 24) acc = 0;
      sinceSave += dt;
      if (sinceSave > 2) {
        sinceSave = 0;
        onSave();
      }
      syncHud();
    }
    if (ended(world) && !done) {
      done = true;
      selected = null;
      syncHud();
      onSave();
      onEnd(world.phase as "won" | "lost");
    }
    scene?.render(world, prev, paused || ended(world) ? 1 : Math.min(1, acc / DT), now, selected, calm);
    raf = requestAnimationFrame(frame);
  }
  const visibility = () => {
    last = 0;
    if (document.hidden) onSave();
  };

  function fit() {
    if (!stage || !scene) return;
    const r = stage.getBoundingClientRect();
    scene.resize(r.width, r.height, Math.min(3, devicePixelRatio || 1));
    const L = scene.layout;
    size = { w: r.width, h: r.height, tile: L.tile, cx: L.x + L.size / 2, cy: L.y + L.size / 2, top: L.y, bottom: L.y + L.size };
    spots = map.spots.map((_, i) => scene!.spotPoint(i)!);
  }
  let observer: ResizeObserver | undefined;
  onMount(() => {
    if (!canvas) return;
    scene = createScene(canvas);
    scene.setSkin(skin);
    scene.setMap(map);
    observer = new ResizeObserver(fit);
    if (stage) observer.observe(stage);
    fit();
    syncHud();
    document.addEventListener("visibilitychange", visibility);
    raf = requestAnimationFrame(frame);
  });
  $effect(() => {
    scene?.setSkin(skin);
  });
  onDestroy(() => {
    cancelAnimationFrame(raf);
    observer?.disconnect();
    if (toastTimer) clearTimeout(toastTimer);
    if (typeof document !== "undefined") document.removeEventListener("visibilitychange", visibility);
  });

  // ------------------------------------------------------------------ the ring of choices round a spot
  const BTN = 72, GAP = 6;
  /**
   * where the ring of buttons goes round a spot: as close to it as fits, leaning toward the middle of
   * the board, and never over another build spot or tower, so a tap meant for a neighbour can never
   * buy something. the buttons stay inside the board area, clear of the counters and the controls
   */
  function ringAt(i: number, count: number): Pos[] {
    const s = spots[i];
    if (!s) return [];
    const pad = BTN / 2 + 4, spotR = spotSize / 2;
    const toward = Math.atan2(size.cy - s.y, size.cx - s.x);
    const inside = (p: Pos) => p.x >= pad && p.x <= size.w - pad && p.y >= pad && p.y <= size.h - pad;
    const near = (p: Pos, q: Pos, room: number) => Math.hypot(p.x - q.x, p.y - q.y) < room;
    const candidates: (Pos & { cost: number })[] = [];
    for (let r = BTN / 2 + spotR + GAP; r <= 320; r += 6)
      for (let k = 0; k < 48; k++) {
        const a = (k / 48) * Math.PI * 2;
        const off = Math.abs(Math.atan2(Math.sin(a - toward), Math.cos(a - toward)));
        const p = { x: s.x + Math.cos(a) * r, y: s.y + Math.sin(a) * r, cost: r + off * 30 };
        if (inside(p)) candidates.push(p);
      }
    candidates.sort((a, b) => a.cost - b.cost);
    const out: Pos[] = [];
    for (const strict of [true, false]) {
      for (const p of candidates) {
        if (out.length >= count) break;
        if (out.some((q) => near(p, q, BTN + GAP))) continue;
        if (strict && spots.some((o, j) => j !== i && near(p, o, BTN / 2 + spotR + GAP))) continue;
        out.push({ x: p.x, y: p.y });
      }
      if (out.length >= count) break;
    }
    // read round the spot in one direction, so the order of the towers stays the same
    const angle = (p: Pos) => (Math.atan2(p.y - s.y, p.x - s.x) - toward + Math.PI * 3) % (Math.PI * 2);
    return out.sort((a, b) => angle(a) - angle(b));
  }
  /** a copy of the tower on a spot as it is now: the world changes in place, so a fresh copy is what tells the screen */
  const look = (i: number, _levels: string) => {
    const t = towerAt(world, i);
    return t ? { ...t } : undefined;
  };
  const chosenTower = $derived(selected !== null ? look(selected, hud.levels) : undefined);
  // never bigger than the gap between two spots, so on a phone each spot still owns its own 44px
  const spotSize = $derived(Math.max(44, Math.min(size.tile * 0.95, size.tile * SPOT_SPACING - 1)));
  const labelTop = $derived(size.top >= 52 ? size.top - 46 : size.top + 10);
  const ring = $derived(selected !== null && spots[selected] ? ringAt(selected, chosenTower ? 2 : TOWER_KINDS.length) : []);
  type Box = { l: number; t: number; r: number; b: number };
  const around = (p: Pos, half: number): Box => ({ l: p.x - half, t: p.y - half, r: p.x + half, b: p.y + half });
  /** the call's own size, once it is on screen: a long one is two lines on a phone */
  let toastH = $state(0), toastW = $state(0);
  // under the board when there is room, lifted to stay whole inside the stage when it is tall; with no
  // room under the board, over its bottom edge. an open ring never sits over it: the call goes to the
  // first of its other places (above the board, the board's top or bottom edge, else the nearest row
  // in the stage) that the ring leaves clear
  const toastTop = $derived.by(() => {
    const h = toastH || 36, w = toastW || size.w;
    const usual = size.h - size.bottom >= 52 ? Math.min(size.bottom + 10, size.h - h - 4) : size.bottom - h - 10;
    if (!ring.length) return usual;
    const buttons = ring.map((p) => around(p, BTN / 2));
    const clear = (top: number) => !buttons.some((o) => size.w / 2 - w / 2 < o.r && size.w / 2 + w / 2 > o.l && top < o.b && top + h > o.t);
    const above = size.top >= h + 20 ? size.top - h - 10 : size.top + 10;
    const rows: number[] = [];
    for (let top = 4; top <= size.h - h - 4; top += 4) rows.push(top);
    rows.sort((a, b) => Math.abs(a - usual) - Math.abs(b - usual));
    return [usual, above, size.top + 10, size.bottom - h - 10, ...rows].find(clear) ?? usual;
  });
  /** the label's own size, once it is on screen */
  let ringLabel = $state({ w: 0, h: 0 });
  /**
   * every place the label over the ring can go, by its middle and top, best first: the usual places in the
   * middle (above the board, under it, its top or bottom edge), then anywhere in the stage, nearest the
   * chosen spot first. none of them is cut off by the edge of the stage
   */
  const ringLabelPlaces = $derived.by(() => {
    const at = selected !== null ? spots[selected] : undefined;
    if (!at) return [];
    const w = ringLabel.w || 200, h = ringLabel.h || 26, m = 4;
    const under = size.h - size.bottom >= h + 20 ? size.bottom + 10 : size.bottom - h - 10;
    const usual = [labelTop, under, size.top + 10, size.bottom - h - 10].map((top) => ({ x: size.w / 2, top }));
    const anywhere: { x: number; top: number; far: number }[] = [];
    const left = w / 2 + m, right = Math.max(left, size.w - w / 2 - m);
    for (let top = m; top <= size.h - h - m; top += 8)
      for (let x = left; x <= right; x += 8) anywhere.push({ x, top, far: Math.hypot(x - at.x, top + h / 2 - at.y) });
    anywhere.sort((a, b) => a.far - b.far);
    return [...usual, ...anywhere];
  });
  // the label over the ring never hides a tower picture or price on the ring. it goes to the first place
  // that hides nothing: no ring button, no call that is up, no tower or empty spot on the board. when
  // there is no such place it hides as few towers as it can, then empty spots, then the call, and never
  // anything on the ring
  const ringLabelAt = $derived.by(() => {
    const w = ringLabel.w || 200, h = ringLabel.h || 26, m = 4;
    const hits = (p: { x: number; top: number }, o: Box) => p.x - w / 2 - m < o.r && p.x + w / 2 + m > o.l && p.top - m < o.b && p.top + h + m > o.t;
    const buttons = ring.map((p) => around(p, BTN / 2));
    const tw = toastW || size.w;
    const calls: Box[] = toast ? [{ l: size.w / 2 - tw / 2, t: toastTop, r: size.w / 2 + tw / 2, b: toastTop + (toastH || 36) }] : [];
    const built = (i: number) => i === selected || !!look(i, hud.levels);
    const towers = spots.filter((_, i) => built(i)).map((p) => around(p, spotSize / 2));
    const empty = spots.filter((_, i) => !built(i)).map((p) => around(p, spotSize / 2));
    const keepsClear = (...of: Box[][]) => (p: { x: number; top: number }) => !of.some((boxes) => boxes.some((o) => hits(p, o)));
    let best: { x: number; top: number } | undefined, fewest = Infinity;
    for (const p of ringLabelPlaces.filter(keepsClear(buttons, calls))) {
      const n = towers.filter((o) => hits(p, o)).length * 100 + empty.filter((o) => hits(p, o)).length;
      if (n < fewest) [best, fewest] = [p, n];
      if (!n) break;
    }
    return best ?? ringLabelPlaces.find(keepsClear(buttons)) ?? { x: size.w / 2, top: labelTop };
  });
  const hint = $derived(
    hud.wave === 0 && selected === null
      ? hud.towers === 0 ? "tap a + to build a tower" : "tap start when you are ready"
      : "",
  );
  const coin = `<svg class="coin-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v9M9.5 9.5h4a1.5 1.5 0 0 1 0 3h-3a1.5 1.5 0 0 0 0 3h4"/></svg>`;
</script>

<div class="play" data-phase={hud.phase}>
  <div class="hud">
    <button id="pause" class="iconbtn secondary" aria-label="pause" onclick={onPause}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS.pause} /></svg><span class="wide-only" aria-hidden="true">pause</span>
    </button>
    <span class="count" id="snacks" role="img" aria-label={`${hud.snacks} ${skin.names.snacks} left`}>
      <span class="icon"><Art paint={(c) => paintIcon(c, skin.home, 0, 0)} /></span>{hud.snacks}
    </span>
    <span class="count" id="coins" role="img" aria-label={`${hud.coins} coins`}>{@html coin}{hud.coins}</span>
    <span class="grow"></span>
    <span class="wave-count" id="wave">{waveLabel(hud.wave, map.waves.length, hud.phase)}</span>
  </div>

  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="stage" bind:this={stage} onclick={stageTap}>
    <canvas bind:this={canvas} aria-hidden="true"></canvas>
    {#each spots as p, i (i)}
      {@const t = look(i, hud.levels)}
      <button
        class="spot"
        data-spot={i}
        data-tower={t?.kind ?? ""}
        aria-label={t ? `${skin.names.towers[t.kind]}, level ${t.level + 1}` : `build spot ${i + 1}`}
        aria-expanded={selected === i}
        style:left={`${p.x}px`}
        style:top={`${p.y}px`}
        style:width={`${spotSize}px`}
        style:height={`${spotSize}px`}
        onclick={() => choose(i)}
      ></button>
    {/each}

    {#if selected !== null && spots[selected]}
      {#if chosenTower}
        {@const t = chosenTower}
        {@const cost = upgradeCost(t)}
        {@const [upAt, sellAt] = ring}
        <span class="ring-label" bind:offsetWidth={ringLabel.w} bind:offsetHeight={ringLabel.h} style:left={`${ringLabelAt.x}px`} style:top={`${ringLabelAt.top}px`}>{selling ? `sell the ${skin.names.towers[t.kind]} for ${refundOf(t)} coins?` : `${skin.names.towers[t.kind]} · level ${t.level + 1}`}</span>
        <button id="upgrade" class="ring-btn" style:left={`${upAt.x}px`} style:top={`${upAt.y}px`} disabled={cost === null || hud.coins < cost}
          aria-label={cost === null ? "top level" : `make it better, ${cost} coins`} onclick={better}>
          <span class="icon"><Art paint={(c) => paintIcon(c, skin.towers[t.kind], Math.min(MAX_LEVEL, t.level + 1))} /></span>
          <span class="price">{#if cost === null}top{:else}{@html coin}{cost}{/if}</span>
        </button>
        <button id="sell" class="ring-btn sell" class:sure={selling} style:left={`${sellAt.x}px`} style:top={`${sellAt.y}px`}
          aria-label={selling ? `yes, sell it for ${refundOf(t)} coins` : `sell it for ${refundOf(t)} coins`} onclick={letGo}>
          <span class="word">{selling ? "yes, sell" : "sell"}</span>
          <span class="price">{@html coin}{refundOf(t)}</span>
        </button>
      {:else}
        {@const at = ring}
        <span class="ring-label" bind:offsetWidth={ringLabel.w} bind:offsetHeight={ringLabel.h} style:left={`${ringLabelAt.x}px`} style:top={`${ringLabelAt.top}px`}>pick a tower</span>
        {#each TOWER_KINDS as kind, k (kind)}
          <button class="ring-btn" id={`build-${kind}`} data-kind={kind} style:left={`${at[k].x}px`} style:top={`${at[k].y}px`}
            disabled={hud.coins < TOWERS[kind].cost} aria-label={`${skin.names.towers[kind]}, ${TOWERS[kind].cost} coins`} onclick={() => place(kind)}>
            <span class="icon"><Art paint={(c) => paintIcon(c, skin.towers[kind])} /></span>
            <span class="price">{@html coin}{TOWERS[kind].cost}</span>
          </button>
        {/each}
      {/if}
    {/if}
    {#if hint}<span class="hint" style:top={`${labelTop}px`}>{hint}</span>{/if}
    {#if toast}<span class="toast" role="status" bind:offsetHeight={toastH} bind:offsetWidth={toastW} style:top={`${toastTop}px`}>{toast}</span>{/if}
  </div>

  <div class="controls">
    <button id="go" class="primary go" disabled={!hud.canStart} onclick={go}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS.play} /></svg>start wave
    </button>
    <button id="fast" class="secondary fast" aria-pressed={fast} aria-label="double speed" onclick={() => { sound.play("tap"); fast = !fast; }}>2x</button>
  </div>
</div>
