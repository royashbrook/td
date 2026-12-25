// what the play screen says, worked out from plain numbers so the words can be checked without a screen
import type { Names } from "../skins/types.ts";

/** the call at the end of a wave: a clean wave is a hooray, and a wave that cost snacks says so, kindly */
export function waveDone(bonus: number, lost: number, names: Pick<Names, "snack" | "snacks">): string {
  if (lost <= 0) return `hooray! +${bonus} coins`;
  return `phew! ${lost} ${lost === 1 ? names.snack : names.snacks} got nibbled. +${bonus} coins`;
}

/** how long a call stays up, ms: a short one as ever, a longer one by its length, for a young reader */
export function toastTime(text: string): number {
  return Math.min(6000, Math.max(1800, text.length * 90));
}

/** the answer to a tap on something that costs more than there is */
export function needMore(coins: number): string {
  return `you need ${coins} more ${coins === 1 ? "coin" : "coins"}`;
}

/** which wave: before the first, how many there are; during one, that one; between two, the next */
export function waveLabel(wave: number, total: number, phase: string): string {
  if (!wave) return `${total} waves`;
  if (phase === "ready" && wave < total) return `next: wave ${wave + 1} of ${total}`;
  return `wave ${wave} of ${total}`;
}
