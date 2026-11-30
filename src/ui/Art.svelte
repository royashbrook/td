<script lang="ts">
  import { onDestroy, onMount } from "svelte";
  // a small drawn picture. it paints once it has a size, again when it changes size, and again
  // whenever what it paints changes
  let { paint }: { paint: (canvas: HTMLCanvasElement) => void } = $props();
  let canvas = $state<HTMLCanvasElement>();
  let observer: ResizeObserver | undefined;
  $effect(() => {
    if (canvas) paint(canvas);
  });
  onMount(() => {
    observer = new ResizeObserver(() => canvas && paint(canvas));
    if (canvas) observer.observe(canvas);
  });
  onDestroy(() => observer?.disconnect());
</script>

<canvas bind:this={canvas} class="art" aria-hidden="true"></canvas>
