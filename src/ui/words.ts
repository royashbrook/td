// what the play screen says, worked out from plain numbers so the words can be checked without a screen
import type { Names } from "../skins/types.ts";

/** the call at the end of a wave: a clean wave is a hooray, and a wave that cost snacks says so, kindly */
export function waveDone(bonus: number, lost: number, names: Pick<Names, "snack" | "snacks">): string {
  if (lost <= 0) return `hooray! +${bonus} coins`;
  return `phew! ${lost} ${lost === 1 ? names.snack : names.snacks} got nibbled. +${bonus} coins`;
}
