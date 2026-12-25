import { test } from "node:test";
import assert from "node:assert/strict";
import { anywhere, around, placeLabel } from "../src/ui/label.ts";

// a 400px stage with a 100x20 label: the usual places are the middle of the top and bottom rows
const stage = { w: 400, h: 400 }, w = 100, h = 20;
const usual = [{ x: 200, top: 10 }, { x: 200, top: 370 }];
const scene = (over) => ({ w, h, usual, rest: anywhere(stage, { x: 200, y: 200 }, w, h), buttons: [], call: null, spots: [], built: [], selected: -1, spotSize: 44, ...over });
const covers = (p, o) => p.x - w / 2 < o.r && p.x + w / 2 > o.l && p.top < o.b && p.top + h > o.t;

test("with nothing in the way the label takes its first usual place", () => {
  assert.deepEqual(placeLabel(scene()), usual[0]);
});

test("a usual place is measured as it always was: a ring button 2px off is not in the way", () => {
  // the label's bottom is at 30; a button whose top is 2px under it
  const button = { l: 170, t: 32, r: 242, b: 104 };
  assert.deepEqual(placeLabel(scene({ buttons: [button] })), usual[0]);
});

test("the tapped spot counts as a tower, so the label never sits on what was tapped", () => {
  const p = placeLabel(scene({ spots: [{ x: 200, y: 20 }], built: [false], selected: 0 }));
  assert.deepEqual(p, usual[1]);
});

test("an empty spot under a usual place sends the label to the next one", () => {
  assert.deepEqual(placeLabel(scene({ spots: [{ x: 200, y: 20 }], built: [false] })), usual[1]);
});

test("a tower under a usual place sends the label somewhere that hides no tower", () => {
  const spots = [{ x: 200, y: 20 }, { x: 200, y: 380 }];
  const p = placeLabel(scene({ spots, built: [true, true], selected: -1 }));
  for (const s of spots) assert.ok(!covers(p, around(s, 22)), `the label at ${JSON.stringify(p)} is on the tower at ${JSON.stringify(s)}`);
});

test("when every place is under the call, the label still never covers a ring button", () => {
  const buttons = [around({ x: 200, y: 20 }, 36), around({ x: 200, y: 380 }, 36)];
  const p = placeLabel(scene({ buttons, call: { l: 0, t: 0, r: 400, b: 400 } }));
  for (const b of buttons) assert.ok(!covers(p, b), `the label at ${JSON.stringify(p)} is on a ring button`);
});

test("every place anywhere is whole inside the stage, nearest first", () => {
  const all = anywhere(stage, { x: 50, y: 50 }, w, h);
  for (const p of all) assert.ok(p.x - w / 2 >= 0 && p.x + w / 2 <= stage.w && p.top >= 0 && p.top + h <= stage.h);
  const far = (p) => Math.hypot(p.x - 50, p.top + h / 2 - 50);
  for (let i = 1; i < all.length; i++) assert.ok(far(all[i - 1]) <= far(all[i]));
});
