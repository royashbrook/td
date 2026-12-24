import { test } from "node:test";
import assert from "node:assert/strict";
import { SKINS } from "../src/skins/index.ts";
import { waveDone } from "../src/ui/words.ts";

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
