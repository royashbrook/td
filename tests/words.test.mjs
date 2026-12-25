import { test } from "node:test";
import assert from "node:assert/strict";
import { SKINS } from "../src/skins/index.ts";
import { needMore, toastTime, waveDone, waveLabel } from "../src/ui/words.ts";

const garden = SKINS.find((s) => s.id === "garden").names;

test("a clean wave is a hooray, and a wave that cost snacks says so kindly, with the count", () => {
  assert.equal(waveDone(17, 0, garden), "hooray! +17 coins");
  assert.equal(waveDone(17, 3, garden), "phew! 3 veggies got nibbled. +17 coins");
  assert.equal(waveDone(21, 1, garden), "phew! 1 veggie got nibbled. +21 coins");
  for (const s of SKINS) {
    assert.ok(waveDone(17, 2, s.names).includes(`2 ${s.names.snacks} got nibbled`), s.id);
    assert.ok(waveDone(17, 1, s.names).includes(`1 ${s.names.snack} got nibbled`), s.id);
  }
});

test("a short call stays up as long as ever, and a longer one long enough to read", () => {
  const space = SKINS.find((s) => s.id === "space").names;
  assert.equal(toastTime("wave 2!"), 1800);
  assert.equal(toastTime(waveDone(17, 0, garden)), 1800);
  const phew = toastTime(waveDone(17, 1, space));
  assert.ok(phew >= 3500, `a two line call is up ${phew}ms`);
  assert.ok(phew <= 6000, "and never hangs about for ages");
  assert.ok(toastTime(waveDone(17, 3, garden)) <= phew, "a shorter call is never up longer than a longer one");
});

test("a tap on something too dear is told how many more coins it takes", () => {
  assert.equal(needMore(15), "you need 15 more coins");
  assert.equal(needMore(1), "you need 1 more coin");
});

test("the wave label names the wave under way, and between waves the one coming next", () => {
  assert.equal(waveLabel(0, 5, "ready"), "5 waves");
  assert.equal(waveLabel(1, 5, "wave"), "wave 1 of 5");
  assert.equal(waveLabel(3, 5, "ready"), "next: wave 4 of 5");
  assert.equal(waveLabel(5, 5, "wave"), "wave 5 of 5");
  assert.equal(waveLabel(5, 5, "won"), "wave 5 of 5");
  assert.equal(waveLabel(2, 5, "lost"), "wave 2 of 5");
});
