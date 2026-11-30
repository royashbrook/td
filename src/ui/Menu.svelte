<script lang="ts">
  import type { MapInfo } from "../content/maps.ts";
  import type { Skin } from "../skins/types.ts";
  import { paintMap, paintSkinCard } from "../view/previews.ts";
  import Art from "./Art.svelte";
  import { ICONS } from "./icons.ts";

  let {
    title, maps, stars, open, skins, skin, playLabel, playNote, notice,
    onPlay, onMap, onSkin, onHowto, onAbout,
  }: {
    title: string;
    maps: MapInfo[];
    stars: Record<string, number>;
    open: boolean[];
    skins: Skin[];
    skin: Skin;
    playLabel: string;
    playNote: string;
    notice: string;
    onPlay: () => void;
    onMap: (i: number) => void;
    onSkin: (id: string) => void;
    onHowto: () => void;
    onAbout: () => void;
  } = $props();
</script>

<div class="menu">
  <div class="menu-head">
    <h1 class="wordmark">{title}</h1>
    <button id="play" class="primary play-now" onclick={onPlay}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS.play} /></svg>
      <span>{playLabel}<small>{playNote}</small></span>
    </button>
    <div class="skins" role="group" aria-label="pick a world">
      {#each skins as s (s.id)}
        <button class="skin" id={`skin-${s.id}`} aria-pressed={s.id === skin.id} onclick={() => onSkin(s.id)}>
          <span class="pic"><Art paint={(c) => paintSkinCard(c, s)} /></span>
          <span>{s.label}</span>
        </button>
      {/each}
    </div>
    {#if notice}<p class="note" role="status">{notice}</p>{/if}
    <div class="menu-foot">
      <button id="howto" class="secondary" onclick={onHowto}>how to play</button>
      <button id="about" class="secondary" onclick={onAbout}>about</button>
    </div>
  </div>
  <div class="maps-wrap">
    <h2>maps</h2>
    <div class="maps">
      {#each maps as m, i (m.id)}
        {@const got = stars[m.id] ?? 0}
        <button class="mapbtn" data-map={m.id} disabled={!open[i]} aria-label={open[i] ? `${m.name}, ${got} of 3 stars` : `${m.name}, locked`} onclick={() => onMap(i)}>
          <span class="pic">
            <Art paint={(c) => paintMap(c, m, skin)} />
            {#if !open[i]}<span class="lock"><svg viewBox="0 0 24 24" aria-hidden="true"><path d={ICONS.lock} /></svg></span>{/if}
          </span>
          <span class="name">{m.name}</span>
          <span class="stars" aria-hidden="true">
            {#each [0, 1, 2] as k (k)}<svg viewBox="0 0 24 24" class:on={k < got}><path d={ICONS.star} /></svg>{/each}
          </span>
        </button>
      {/each}
    </div>
  </div>
</div>
