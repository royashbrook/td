<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import type { MapInfo } from "../content/maps.ts";
  import { DT, MAX_LEVEL, SPOT_SPACING, TOWERS } from "../engine/rules.ts";
  import { build, canStartWave, critterAt, ended, refundOf, sell, startWave, step, towerAt, upgrade, upgradeCost } from "../engine/sim.ts";
  import { TOWER_KINDS, type Ev, type TowerKind, type World } from "../engine/types.ts";
  import type { Sound } from "../lib/sound.ts";
  import type { Skin } from "../skins/types.ts";
  import { paintIcon } from "../view/paint.ts";
  import { createScene, layoutFor, PAD, type Pos, type Scene } from "../view/scene.ts";
  import Art from "./Art.svelte";
  import { ICONS } from "./icons.ts";
  import { needMore, toastTime, waveDone, waveLabel } from "./words.ts";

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
  let tray = $state<HTMLDivElement>();
  let controls = $state<HTMLDivElement>();
  let scene: Scene | null = null;
  /** the stage and the board in it, and where in the stage the tray begins: null when it is beside the board */
  let size = $state<{ w: number; h: number; tile: number; top: number; bottom: number; tray: number | null; short: boolean }>(
    { w: 0, h: 0, tile: 0, top: 0, bottom: 0, tray: null, short: false });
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
  /** what was tapped and cannot be bought: its price, or "top" for a tower that is as good as it gets */
  let refused = $state<number | "top" | null>(null);
  function refuse(what: number | "top") {
    sound.play("nope");
    refused = what;
    // the answer shows where the wave message may be, and the tap just now is what matters
    if (callOverHead) toast = "";
  }
  function choose(i: number) {
    sound.play("tap");
    selling = false;
    refused = null;
    selected = selected === i ? null : i;
  }
  function place(kind: TowerKind) {
    if (selected === null) return;
    if (!build(world, map, selected, kind)) return refuse(TOWERS[kind].cost);
    sound.play("build");
    selected = null;
    syncHud();
    onSave();
  }
  function better() {
    const t = selected === null ? undefined : towerAt(world, selected);
    if (selected === null || !t) return;
    const cost = upgradeCost(t);
    if (!upgrade(world, selected)) return refuse(cost ?? "top");
    sound.play("upgrade");
    refused = null;
    syncHud();
    onSave();
  }
  /** selling asks once: the first tap says what it would give back, the second sells */
  let selling = $state(false);
  function letGo() {
    if (!selling) {
      sound.play("tap");
      selling = true;
      refused = null;
      if (callOverHead) toast = "";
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
  /** a tap on the board closes the tray. a tap anywhere but sell, on the board or the tray, takes the sell question back */
  function stageTap(e: MouseEvent) {
    selling = false;
    if (!(e.target as HTMLElement).closest("button")) selected = null;
  }
  function trayTap(e: MouseEvent) {
    if (!(e.target as HTMLElement).closest("#sell")) selling = false;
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
    if (!stage || !scene || !tray || !controls) return;
    const r = stage.getBoundingClientRect();
    // upright, the tray goes under the board, inside the stage. held sideways it is in the side panel
    const upright = matchMedia("(orientation: portrait)").matches;
    const tall = upright ? tray.offsetHeight : 0;
    // with too little room there the board gets smaller, but not so small that a finger can't tell two spots
    // apart: on a screen that short the tray borrows the start and 2x row while it is open
    const kept = layoutFor(r.width, r.height, PAD, tall);
    const short = upright && kept.size < layoutFor(r.width, r.height).size && kept.tile * 0.95 < 44;
    scene.resize(r.width, r.height, Math.min(3, devicePixelRatio || 1), short ? Math.max(0, tall - controls.offsetHeight) : tall);
    const L = scene.layout;
    size = {
      w: r.width, h: r.height, tile: L.tile, top: L.y, bottom: L.y + L.size,
      tray: upright ? r.height - tall + (short ? controls.offsetHeight : 0) : null, short,
    };
    spots = map.spots.map((_, i) => scene!.spotPoint(i)!);
  }
  let observer: ResizeObserver | undefined;
  onMount(() => {
    if (!canvas) return;
    scene = createScene(canvas);
    scene.setSkin(skin);
    scene.setMap(map);
    observer = new ResizeObserver(fit);
    for (const el of [stage, tray]) if (el) observer.observe(el);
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

  // ------------------------------------------------------------------ the tray of choices for the open spot
  /** a copy of the tower on a spot as it is now: the world changes in place, so a fresh copy is what tells the screen */
  const look = (i: number, _levels: string) => {
    const t = towerAt(world, i);
    return t ? { ...t } : undefined;
  };
  const chosenTower = $derived(selected !== null ? look(selected, hud.levels) : undefined);
  // never bigger than the gap between two spots, so on a phone each spot still owns its own 44px
  const spotSize = $derived(Math.max(44, Math.min(size.tile * 0.95, size.tile * SPOT_SPACING - 1)));
  /** the call's own height, once it is on screen: a long one is two lines on a phone */
  let toastH = $state(0);
  /** the height of the tray's top line, while it is open */
  let headH = $state(0);
  // the call goes under the board when there is room, lifted to stay whole inside the stage when it is tall,
  // and over the board's bottom edge when there is none. an open tray under the board lends it its top line
  const toastTop = $derived.by(() => {
    const h = toastH || 36;
    const lent = selected !== null && size.tray !== null;
    const end = lent ? size.tray! + headH : size.h - 4;
    const fits = lent ? end - size.bottom >= h : size.h - size.bottom >= 52;
    return fits ? Math.min(size.bottom + 10, end - h) : size.bottom - h - 10;
  });
  /** the call is on the tray's top line, so that line waits */
  const callOverHead = $derived(!!toast && selected !== null && size.tray !== null && toastTop + (toastH || 36) > size.tray);
  // the hint goes above the board, or under it, or over its top edge, wherever there is room first
  const hintTop = $derived(size.top >= 52 ? size.top - 46 : size.h - size.bottom >= 52 ? size.bottom + 10 : size.top + 10);
  /** the tray's top line: the answer to the last tap, else what is open */
  const trayHead = $derived.by(() => {
    if (refused === "top") return "this is the top level!";
    if (refused !== null && refused > hud.coins) return needMore(refused - hud.coins);
    if (!chosenTower) return "pick a tower";
    const name = skin.names.towers[chosenTower.kind];
    return selling ? `sell the ${name} for ${refundOf(chosenTower)} coins?` : `${name} · level ${chosenTower.level + 1}`;
  });

  // with a font wider than the ones it was laid out for, what is in the tray shrinks a step at a time until
  // none of it is cut: the choices together, and the top line on its own. the buttons keep their size
  function fitText() {
    if (!tray || selected === null) return;
    const head = tray.querySelector<HTMLElement>(".tray-head")!, choices = tray.querySelector<HTMLElement>(".choices")!;
    const buttons = [...choices.children];
    const shrink = (name: string, least: number, cut: () => boolean) => {
      for (let k = 10; k >= least; k--) {
        tray!.style.setProperty(name, String(k / 10));
        if (!cut()) return;
      }
    };
    shrink("--fit", 3, () => buttons.some((b) => b.scrollWidth > b.clientWidth || b.scrollHeight > b.clientHeight + 2));
    shrink("--head-fit", 5, () => head.scrollWidth > head.clientWidth + 1 || head.offsetHeight > choices.getBoundingClientRect().top - tray!.getBoundingClientRect().top + 2);
  }
  $effect(() => {
    void [chosenTower, trayHead, skin, size];
    fitText();
  });

  // where the tray and the start and 2x buttons take turns in one place, a tap meant for the one that was
  // there must not land on the one that is there now: for a moment after they swap, neither takes a tap
  const SETTLE = 400;
  let swappedAt = 0;
  const open = $derived(selected !== null);
  $effect(() => {
    void open;
    swappedAt = performance.now();
  });
  function tooSoon(e: MouseEvent) {
    if (size.short && performance.now() - swappedAt < SETTLE) e.stopPropagation();
  }
  const hint = $derived(
    hud.wave === 0 && selected === null
      ? hud.towers === 0 ? "tap a + to build a tower" : "tap start when you are ready"
      : "",
  );
  const coin = `<svg class="coin-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v9M9.5 9.5h4a1.5 1.5 0 0 1 0 3h-3a1.5 1.5 0 0 0 0 3h4"/></svg>`;
</script>

<div class="play" class:short={size.short} data-phase={hud.phase}>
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

    {#if hint && size.tray !== null}<span class="hint" style:top={`${hintTop}px`}>{hint}</span>{/if}
    {#if toast}<span class="toast" role="status" bind:offsetHeight={toastH} style:top={`${toastTop}px`}>{toast}</span>{/if}
  </div>

  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="tray" class:open={selected !== null} bind:this={tray} onclickcapture={tooSoon} onclick={trayTap}>
    {#if hint && size.tray === null}<span class="hint">{hint}</span>{/if}
    {#if selected !== null}
      <p class="tray-head" id="tray-head" aria-live="polite" class:waits={callOverHead} bind:offsetHeight={headH}>{trayHead}</p>
      <div class="choices" role="group" aria-labelledby="tray-head">
        {#if chosenTower}
          {@const t = chosenTower}
          {@const cost = upgradeCost(t)}
          <button id="upgrade" class="choice" aria-disabled={cost === null || hud.coins < cost}
            aria-label={cost === null ? "top level" : `make it better, ${cost} coins`} onclick={better}>
            <span class="icon"><Art paint={(c) => paintIcon(c, skin.towers[t.kind], Math.min(MAX_LEVEL, t.level + 1))} /></span>
            <span class="word">{cost === null ? "top level" : "make it better"}</span>
            {#if cost !== null}<span class="price">{@html coin}{cost}</span>{/if}
          </button>
          <button id="sell" class="choice" class:sure={selling}
            aria-label={selling ? `yes, sell it for ${refundOf(t)} coins` : `sell it for ${refundOf(t)} coins`} onclick={letGo}>
            <span class="word">{selling ? "yes, sell" : "sell"}</span>
            <span class="price">+{@html coin}{refundOf(t)}</span>
          </button>
        {:else}
          {#each TOWER_KINDS as kind (kind)}
            <button class="choice" id={`build-${kind}`} aria-disabled={hud.coins < TOWERS[kind].cost}
              aria-label={`${skin.names.towers[kind]}, ${TOWERS[kind].cost} coins`} onclick={() => place(kind)}>
              <span class="icon"><Art paint={(c) => paintIcon(c, skin.towers[kind])} /></span>
              <span class="word">{skin.names.towers[kind]}</span>
              <span class="price">{@html coin}{TOWERS[kind].cost}</span>
            </button>
          {/each}
        {/if}
      </div>
    {/if}
  </div>

  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="controls" bind:this={controls} onclickcapture={tooSoon}>
    <button id="go" class="primary go" disabled={!hud.canStart} onclick={go}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS.play} /></svg>start wave
    </button>
    <button id="fast" class="secondary fast" aria-pressed={fast} aria-label="double speed" onclick={() => { sound.play("tap"); fast = !fast; }}>2x</button>
  </div>
</div>
