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

// the first usual place is x 150 to 250, top 10 to 30. a ring button (36px either way round its middle) or a
// spot (22px either way at this size) `gap` px under it or beside it; a negative gap is on it
const buttonUnder = (gap) => around({ x: 200, y: 30 + gap + 36 }, 36), buttonBeside = (gap) => around({ x: 250 + gap + 36, y: 20 }, 36);
const spotUnder = (gap) => ({ x: 200, y: 30 + gap + 22 }), spotBeside = (gap) => ({ x: 250 + gap + 22, y: 20 });
test("a usual place is kept with a ring button, tower or empty spot 1 or 2px away, and left only when one is really on it", () => {
  for (const gap of [1, 2]) {
    for (const b of [buttonUnder(gap), buttonBeside(gap)]) assert.deepEqual(placeLabel(scene({ buttons: [b] })), usual[0], `a ring button ${gap}px off`);
    for (const s of [spotUnder(gap), spotBeside(gap)]) {
      assert.deepEqual(placeLabel(scene({ spots: [s], built: [true] })), usual[0], `a tower ${gap}px off`);
      assert.deepEqual(placeLabel(scene({ spots: [s], built: [false] })), usual[0], `an empty spot ${gap}px off`);
    }
  }
  for (const b of [buttonUnder(-1), buttonBeside(-1)]) assert.deepEqual(placeLabel(scene({ buttons: [b] })), usual[1], "a ring button 1px on it");
  for (const s of [spotUnder(-1), spotBeside(-1)]) {
    assert.deepEqual(placeLabel(scene({ spots: [s], built: [true] })), usual[1], "a tower 1px on it");
    assert.deepEqual(placeLabel(scene({ spots: [s], built: [false] })), usual[1], "an empty spot 1px on it");
  }
});

test("a call keeps its rows and 4px either side, as it always did: 4px off the label stays, closer it moves", () => {
  const call = (gap) => ({ l: 100, t: 30 + gap, r: 300, b: 66 + gap });
  assert.deepEqual(placeLabel(scene({ call: call(4) })), usual[0]);
  assert.deepEqual(placeLabel(scene({ call: call(3) })), usual[1]);
});

test("the first clear usual place wins, in order, before anywhere nearer the ring", () => {
  // four usual places; the first under a ring button, the second under the call; the third and fourth clear
  const four = [{ x: 200, top: 10 }, { x: 200, top: 370 }, { x: 200, top: 100 }, { x: 200, top: 300 }];
  const buttons = [around({ x: 200, y: 20 }, 36)], call = { l: 100, t: 360, r: 300, b: 396 };
  // the rest of the stage starts right by the ring, nearer than any usual place
  const p = placeLabel(scene({ usual: four, rest: anywhere(stage, { x: 50, y: 200 }, w, h), buttons, call }));
  assert.deepEqual(p, four[2]);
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
