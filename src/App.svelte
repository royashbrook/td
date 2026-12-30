<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  import game from "../game.json" with { type: "json" };
  import { MAPS, type MapInfo } from "./content/maps.ts";
  import { TOWERS } from "./engine/rules.ts";
  import { saveWorld } from "./engine/save.ts";
  import { createWorld, ended, stars as starsOf } from "./engine/sim.ts";
  import { TOWER_KINDS } from "./engine/types.ts";
  import { installControl } from "./install.ts";
  import { clearSlot, mapChanged, openAll, unlocked, writable, writeSlot, type Progress, type Run, type Settings } from "./lib/saves.ts";
  import { createSound } from "./lib/sound.ts";
  import { updateControl, type UpdateCheck } from "./pwa.ts";
  import { DEFAULT_SKIN, SKINS, skinById } from "./skins/index.ts";
  import { paintIcon } from "./view/paint.ts";
  import Art from "./ui/Art.svelte";
  import { ICONS } from "./ui/icons.ts";
  import Menu from "./ui/Menu.svelte";
  import Play from "./ui/Play.svelte";
  import Sheet from "./ui/Sheet.svelte";
  import { waveLabel } from "./ui/words.ts";

  const ETHOS = "no ads, no lives, no timers, nothing to buy, no accounts, no cookies, nothing sold or shared.";
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const slots = openAll(MAPS, DEFAULT_SKIN);
  let progress = $state.raw<Progress>(slots.progress.value);
  let settings = $state.raw<Settings>(slots.settings.value);
  const loaded = slots.run.value;
  let run = $state.raw<Run<MapInfo> | null>(loaded && !ended(loaded.world) ? loaded : null);
  let runId = $state(0);
  let screen = $state<"menu" | "play">("menu");
  let sheet = $state<"" | "about" | "howto" | "ios" | "pause" | "restart" | "switch" | "end">("");
  let fast = $state(false);
  let pendingMap = $state(-1);
  let result = $state<{ phase: "won" | "lost"; stars: number; best: boolean } | null>(null);
  /** every write so far stuck */
  let saving = $state(Object.values(slots).every(writable));
  const changedMap = mapChanged(slots.run, MAPS);
  const keptOld = !changedMap && Object.values(slots).some((s) => s.state === "kept");

  const skin = $derived(skinById(settings.skin));
  const open = $derived(MAPS.map((_, i) => unlocked(MAPS, progress, i)));
  const sound = createSound(slots.settings.value.sound, slots.settings.value.music);

  $effect(() => {
    document.documentElement.dataset.theme = skin.theme;
  });
  // the tune is for playing, so a tap on the menu (about, how to play) never starts it
  $effect(() => {
    sound.setScene(screen === "play" && sheet === "");
  });

  // ------------------------------------------------------------------ saving
  function saveRun() {
    if (!run) return;
    saving = writeSlot(slots.run, saveWorld(run.world)) && saving;
  }
  function saveProgress() {
    saving = writeSlot(slots.progress, JSON.stringify(progress)) && saving;
  }
  function saveSettings() {
    saving = writeSlot(slots.settings, JSON.stringify(settings)) && saving;
  }
  function setSettings(next: Partial<Settings>) {
    settings = { ...settings, ...next };
    sound.set({ sound: settings.sound, music: settings.music });
    saveSettings();
  }

  // ------------------------------------------------------------------ moving between screens
  const seedOf = (i: number) => (i + 1) * 7919;
  function begin(i: number) {
    const map = MAPS[i];
    run = { world: createWorld(map, seedOf(i)), map };
    runId++;
    result = null;
    fast = false;
    sheet = "";
    screen = "play";
    saveRun();
  }
  function pickMap(i: number) {
    sound.play("tap");
    if (!open[i]) return;
    if (run && !ended(run.world)) {
      if (run.map === MAPS[i]) return resume();
      // another map's game is under way: losing it is a choice, not an accident
      if (run.world.wave > 0 || run.world.towers.length > 0) {
        pendingMap = i;
        sheet = "switch";
        return;
      }
    }
    begin(i);
  }
  function resume() {
    sheet = "";
    screen = "play";
  }
  const nextUp = () => {
    const i = MAPS.findIndex((m, k) => open[k] && !(progress.stars[m.id] > 0));
    return i >= 0 ? i : open.lastIndexOf(true);
  };
  function playNow() {
    sound.play("tap");
    if (run && !ended(run.world)) return resume();
    begin(nextUp());
  }
  function toMenu() {
    // a finished game was cleared when it ended, and is not written back
    if (run && !ended(run.world)) saveRun();
    sheet = "";
    screen = "menu";
    if (run && ended(run.world)) run = null;
  }
  function finished(phase: "won" | "lost") {
    if (!run) return;
    const map = run.map;
    if (phase === "won") {
      const got = starsOf(run.world, map);
      const best = got > (progress.stars[map.id] ?? 0);
      if (best) {
        progress = { ...progress, stars: { ...progress.stars, [map.id]: got } };
        saveProgress();
      }
      result = { phase, stars: got, best };
      sound.play("win");
    } else {
      result = { phase, stars: 0, best: false };
      sound.play("lost");
    }
    saving = clearSlot(slots.run) && saving;
    sheet = "end";
  }
  function closeSheet() {
    const was = sheet;
    sheet = "";
    if (was === "end") toMenu();
  }

  // ------------------------------------------------------------------ shell
  let installVisible = $state(false);
  let updateReady = $state(false);
  let updateNote = $state("");
  let install: ReturnType<typeof installControl>;
  let updates: ReturnType<typeof updateControl>;
  async function checkUpdate() {
    updateNote = "checking...";
    const r: UpdateCheck = await updates.check();
    updateNote = r === "current" ? "you have the newest version" : r === "newer" ? "a new version is ready" : "could not check right now";
  }
  async function applyUpdate() {
    try {
      saveRun();
      await updates.apply();
    } catch {
      updateNote = "the update did not finish. try again in a moment";
    }
  }

  const WAKES = ["pointerup", "touchend", "click", "keydown"];
  const wake = () => sound.wake();
  const visibility = () => {
    sound.setHidden(document.hidden);
    if (document.hidden) saveRun();
  };
  const leaving = () => saveRun();
  onMount(() => {
    install = installControl((v) => (installVisible = v), () => (sheet = "ios"));
    updates = updateControl(() => (updateReady = true));
    for (const type of WAKES) addEventListener(type, wake, { capture: true, passive: true });
    document.addEventListener("visibilitychange", visibility);
    addEventListener("pagehide", leaving);
    // a window into the game for the tests, the same as a player sees it. nothing here changes anything
    (window as unknown as { __game: unknown }).__game = {
      state: () => ({
        screen,
        sheet,
        skin: skin.id,
        theme: document.documentElement.dataset.theme,
        saving,
        fast,
        stars: { ...progress.stars },
        run: run && {
          map: run.map.id,
          phase: run.world.phase,
          step: run.world.step,
          coins: run.world.coins,
          snacks: run.world.snacks,
          wave: run.world.wave,
          waves: run.map.waves.length,
          critters: run.world.critters.length,
          pending: run.world.pending.length,
          towers: run.world.towers.map((t) => ({ spot: t.spot, kind: t.kind, level: t.level })),
        },
      }),
    };
  });
  onDestroy(() => {
    saveRun();
    install?.dispose();
    updates?.dispose();
    sound.dispose();
    if (typeof removeEventListener === "function") {
      for (const type of WAKES) removeEventListener(type, wake, { capture: true });
      document.removeEventListener("visibilitychange", visibility);
      removeEventListener("pagehide", leaving);
    }
  });

  const notice = $derived(
    !saving ? "progress is not being saved on this device right now" : changedMap ? "a map changed in an update, so the game you were playing starts fresh. your stars are safe." : keptOld ? "an old save could not be read, so it is kept safe and a fresh one was started" : "",
  );
  const playLabel = $derived(run && !ended(run.world) ? "keep playing" : "play");
  // the world changes in place, so the note is read afresh each time the menu opens, never kept from before
  const playNote = $derived(
    screen !== "menu" ? "" : run && !ended(run.world)
      ? `${run.map.name}${run.world.wave ? `, ${waveLabel(run.world.wave, run.map.waves.length, run.world.phase)}` : ""}`
      : MAPS[nextUp()].name,
  );
  const nextMap = $derived(run ? MAPS.indexOf(run.map) + 1 : -1);
  const toggles = () => [
    { id: "sound", label: "sound", on: settings.sound, flip: () => setSettings({ sound: !settings.sound }) },
    { id: "music", label: "music", on: settings.music, flip: () => setSettings({ music: !settings.music }) },
  ];
</script>

<span id="version">v{__APP_VERSION__}</span>

{#if screen === "play" && run}
  {#key runId}
    <Play
      world={run.world}
      map={run.map}
      {skin}
      {sound}
      {calm}
      paused={sheet !== ""}
      bind:fast
      onSave={saveRun}
      onEnd={finished}
      onPause={() => { sound.play("tap"); sheet = "pause"; }}
    />
  {/key}
{:else}
  <Menu
    title={game.name}
    maps={MAPS}
    stars={progress.stars}
    {open}
    skins={SKINS}
    {skin}
    {playLabel}
    {playNote}
    {notice}
    onPlay={playNow}
    onMap={pickMap}
    onSkin={(id) => { sound.play("tap"); setSettings({ skin: id }); }}
    onHowto={() => (sheet = "howto")}
    onAbout={() => (sheet = "about")}
  />
{/if}

{#if updateReady}<button class="update" onclick={applyUpdate}>new version, tap to load</button>{/if}

{#snippet switches()}
  <div class="sheetbtns">
    {#each toggles() as t (t.id)}
      <button id={t.id} class="secondary" role="switch" aria-checked={t.on} onclick={t.flip}>{t.label}: {t.on ? "on" : "off"}</button>
    {/each}
  </div>
{/snippet}
{#snippet starRow(n: number)}
  <div class="big-stars" role="img" aria-label={`${n} of 3 stars`}>
    {#each [0, 1, 2] as k (k)}<svg viewBox="0 0 24 24" class:on={k < n}><path d={ICONS.star} /></svg>{/each}
  </div>
{/snippet}

{#if sheet === "about"}
  <Sheet label="about" onClose={closeSheet}>
    <h2 class="sheet-title">{game.name}</h2>
    <p>{game.about}</p>
    {@render switches()}
    <p class="version">version {__APP_VERSION__}, build {__BUILD_ID__}</p>
    <div class="sheetbtns">
      <button type="button" id="game-files" class="secondary" onclick={() => location.replace('/transfer.html')}>Save / load files</button>
      <button class="secondary" onclick={checkUpdate}>check for update</button>
      {#if installVisible}<button id="install" class="secondary" onclick={() => install.prompt()}>install</button>{/if}
    </div>
    {#if updateNote}<p role="status">{updateNote}</p>{/if}
    <p><a class="licences" href="/licenses.md" target="_blank" rel="noopener">licences</a></p>
    <p class="ethos">{ETHOS}</p>
    <p class="maker-mark">made with <svg aria-hidden="true" class="mark-heart" viewBox="0 0 24 24"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" /></svg><span class="sr">love</span> by
      <a href="https://royashbrook.com" target="_blank" rel="noopener">roy</a> +
      <a href="https://royashbrook.com/agents" target="_blank" rel="noopener">ai</a>
      <span class="mark-tail"><span aria-hidden="true" class="mark-dot">·</span>
      <a href="https://github.com/sponsors/royashbrook" target="_blank" rel="noopener">sponsor me</a></span></p>
    <button id="close" class="primary" onclick={closeSheet}>back</button>
  </Sheet>
{:else if sheet === "howto"}
  <Sheet label="how to play" onClose={closeSheet}>
    <h2 class="sheet-title">how to play</h2>
    <ol class="howto">
      <li>critters walk down the road to your <b>{skin.names.home}</b>. they want your {skin.names.snacks}!</li>
      <li>tap a <b>+</b> to build a tower. towers shoo critters away, and they go poof into sparkles.</li>
      <li>tap <b>start wave</b> when you are ready. tap <b>2x</b> to go faster.</li>
      <li>shooed critters leave coins. build more towers, or tap a tower to make it better.</li>
      <li>keep your {skin.names.snacks} safe to win up to three stars. a star opens the next map.</li>
    </ol>
    <div class="guide">
      {#each TOWER_KINDS as kind (kind)}
        <div class="guide-row">
          <span class="guide-icon"><Art paint={(c) => paintIcon(c, skin.towers[kind])} /></span>
          <span><b>{skin.names.towers[kind]}</b> ({TOWERS[kind].cost} coins): {({ splash: "shoos one critter at a time", slow: "makes every critter near it go slow, even the ones that fly", pop: "shoos a whole bunch at once, but not the ones that fly", zap: "reaches far and goes fast, a little at a time" })[kind]}</span>
        </div>
      {/each}
    </div>
    <button id="close" class="primary" onclick={closeSheet}>got it</button>
  </Sheet>
{:else if sheet === "pause" && run}
  <Sheet label="paused" onClose={closeSheet}>
    <h2 class="sheet-title">paused</h2>
    <p class="end-text">{run.map.name}{run.world.wave ? `, ${waveLabel(run.world.wave, run.map.waves.length, run.world.phase)}` : ""}</p>
    {#if notice}<p class="note">{notice}</p>{/if}
    <button id="resume" class="primary" onclick={closeSheet}>keep playing</button>
    {@render switches()}
    <div class="sheetbtns">
      <button id="restart" class="secondary" onclick={() => (sheet = "restart")}>start over</button>
      <button id="maps" class="secondary" onclick={toMenu}>maps</button>
    </div>
  </Sheet>
{:else if sheet === "restart" && run}
  {@const i = MAPS.indexOf(run.map)}
  <Sheet label="start over" onClose={closeSheet}>
    <h2 class="sheet-title">start over?</h2>
    <p class="end-text">your towers and coins go back to how they were at the start.</p>
    <button id="close" class="primary" onclick={() => (sheet = "pause")}>keep playing</button>
    <button id="confirm-restart" class="secondary" onclick={() => begin(i)}>start over</button>
  </Sheet>
{:else if sheet === "switch" && run && pendingMap >= 0}
  <Sheet label="play another map" onClose={closeSheet}>
    <h2 class="sheet-title">play {MAPS[pendingMap].name}?</h2>
    <p class="end-text">your game on {run.map.name} will start fresh next time.</p>
    <button id="confirm-switch" class="primary" onclick={() => begin(pendingMap)}>play {MAPS[pendingMap].name}</button>
    <button id="close" class="secondary" onclick={() => { sheet = ""; resume(); }}>keep playing {run.map.name}</button>
  </Sheet>
{:else if sheet === "end" && run && result}
  <Sheet label={result.phase === "won" ? "you did it" : "try again"} onClose={closeSheet}>
    {#if result.phase === "won"}
      <h2 class="sheet-title">hooray!</h2>
      {@render starRow(result.stars)}
      <p class="end-text">you kept {run.world.snacks} {skin.names.snacks} safe{result.best ? ", your best yet!" : "."}</p>
      {#if nextMap > 0 && nextMap < MAPS.length}
        <button id="next" class="primary" onclick={() => begin(nextMap)}>next map: {MAPS[nextMap].name}</button>
      {/if}
      <div class="sheetbtns">
        <button id="again" class="secondary" onclick={() => begin(MAPS.indexOf(run!.map))}>play again</button>
        <button id="maps" class="secondary" onclick={toMenu}>maps</button>
      </div>
    {:else}
      <h2 class="sheet-title">oh no!</h2>
      <p class="end-text">the critters got all the {skin.names.snacks}, and they say thank you! want to try again?</p>
      <button id="again" class="primary" onclick={() => begin(MAPS.indexOf(run!.map))}>try again</button>
      <button id="maps" class="secondary" onclick={toMenu}>maps</button>
    {/if}
  </Sheet>
{:else if sheet === "ios"}
  <Sheet label="install" onClose={closeSheet}>
    <h2 class="sheet-title">install {game.name}</h2>
    <p>in safari, tap the <b>share</b> button, then <b>add to home screen</b>.</p>
    <button id="close" class="primary" onclick={closeSheet}>back</button>
  </Sheet>
{/if}
