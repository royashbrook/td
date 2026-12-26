# architecture note

**stage:** prototype, 0.x. the name, the id, the one-line about and the hostname live in
`game.json` and nowhere else: the page title, the manifest, the about sheet, the worker's cache name
and the storage keys all read it from there. `package.json` and `wrangler.jsonc` have to spell it out
themselves, and a unit test fails if they drift from `game.json` or if any other file spells it.

**what it is:** a gentle tower defense for a young player on an ipad. critters walk a road toward
home to take the snacks; towers on build spots shoo them, and a shooed critter goes poof into sparkles
and leaves coins. nothing is hurt and nothing dies on screen. clear every wave for up to three stars
(snacks left); a star opens the next map. our own game in the genre, with our own maps, art and words.

**skins:** garden, space and sweets. a skin is plain data in `src/skins/`: names, the shell theme it
wears, and every tower, critter, shot, home and bit of ground as small svg path layers (with how each
piece moves). the view paints whichever skin is chosen; the engine never imports a skin, never names
one, and a unit test holds that. switching skin changes paint only: the same dom, the same game in
progress, the same stars. the shell theme tokens are in `src/app.css` (`:root` is garden,
`[data-theme]` blocks for the others) under the house token contract.

**sharing:** none yet. every map always plays the same from the same taps (each map has a fixed seed),
so a share-a-seed link would be a small step, but there is nothing generated to share.

**shell profile:** casual game. the menu leads with one big play button (it resumes a game under way,
or opens the next map to win), then the three skins, the eight maps and how to play / about. play is
full screen with a pause button; orientation `any`, laid out for ipad portrait (counters on top, start
wave and 2x below the board) and landscape (all of it in a column beside the board), and a phone.

**stack:** svelte 5, strict typescript, vite, playwright on chromium and webkit against the built
artifact. plain svelte, no sveltekit.

## who owns what

| part | where | notes |
|---|---|---|
| engine | `src/engine/` | pure typescript: rules, paths, a fixed 30 steps a second, mulberry32 dice in the world, save and load. no dom, no clock |
| maps | `src/content/maps.ts` | eight maps as paths on a 12 by 12 board and waves written as `"6n 4q"`; build spots are worked out from the paths |
| skins | `src/skins/` | data only, plus shape helpers that write path strings |
| view | `src/view/` | one 2d canvas. the ground, road and decor are painted once per size into an offscreen canvas; spots, towers, critters, shots and sparkles every frame. critters are drawn between steps so motion is smooth on a 120hz screen |
| storage | `src/lib/saves.ts` | progress, settings and the game in progress, each its own versioned slot |
| sound | `src/lib/sound.ts` | synthesized cues and a soft two-bar tune, started on a touch, each with its own remembered switch |
| screens | `src/App.svelte`, `src/ui/` | menu, play (the spots are real buttons over the canvas, and the tray of choices for the open one is off the board), sheets |

## the game

- towers: splash (one critter at a time), slow (everything near it goes slow for a second, flyers too,
  and gets a little shooing), pop (a burst that shoos a whole bunch on the ground, never flyers), zap
  (the longest reach, quick and light). each has three upgrades shown as pips; selling gives back three
  quarters of every coin put in, and asks once first ("sell the sprinkler for 67 coins?").
- critters: normal, quick, tough, flyer (above pop) and a big one at the end of every map that takes
  three snacks if it gets home.
- a tower goes after the critter in reach that is nearest home, never one already shooed that step.
- waves start on a tap, and only once the board is clear: start wave is never lit while critters are
  walking, so a young player who presses it whenever it lights can never hurt herself. 2x runs two
  steps per step of time. each wave takes more shooing than the last by the map's own ramp.
- a tapped spot stays lit, and its choices show in a tray off the board: under it upright, in the side
  panel sideways. the tray has the same place, size and order for every spot, and its room is kept free
  whether it is open or not, so nothing else moves. where a phone's browser bars leave too little room for
  that, it takes the start and 2x row while it is open, and for 0.4s after they swap neither takes a tap.
- a choice that costs too much still takes a tap, and answers with how many more coins it needs.
- a word in the tray is never split or cut: with a font wider than ours, the pictures and text in it shrink a
  step at a time until all of it fits, and the buttons keep their size.
- the tune plays only while a game is on screen and running. a tap on the menu, about or how to play
  makes no sound.
- a hidden page, an open sheet or a turn of the ipad never advances the game.

## saves

`<id>:progress` (stars per map), `<id>:settings` (skin, sound, music) and `<id>:run` (the whole world
of a game under way, with a fingerprint of the map layout it was started on) in localStorage. a game
saved on a map that has since changed in an update is put aside like any unreadable save and only that
game starts fresh, with a note that the stars are safe. every slot is read through a full check and refused whole if
anything is off. a slot that cannot be read (a broken write, a newer version) is copied to
`<id>:kept:<slot>` (or `:2`, `:3`, never over an earlier one) before anything new is written there; if
the copy cannot be made, that slot is never written. a full or blocked store shows a plain note and
the game plays on. a finished game is cleared, so play never offers it again.

## proof

`npm run verify` plays every map with a simple bot through the same calls the screen makes: the bot
must win, a player who builds nothing must lose, two runs on one seed must end the same, and a game
saved half way and loaded back must end exactly as one that never stopped. it also gates the balance: 40 young players
who build anything they can pay for on any free spot, each with her own dice, must win the first two
maps at least 85% of the time, the next three at least 60%, and the last three between 30% and 85%;
no map may be more than 10 points easier than the one before or 25 points harder; and each tower alone
must win the first map at least half the time.

`bash scripts/gate.sh` runs the whole local gate against a fresh clone of the committed tree: npm ci,
type check, the token contract, unit tests, the verifier, build, playwright on both engines, and the
house checker against the build served with the live headers. the log ends `GATE PASS` or `GATE FAIL`.

`npm run shots` takes ipad portrait and landscape screenshots of the menu and a game in every skin.

## not proven here

fun, difficulty for an eight year old, reading level of the words and whether the tray is
obvious need a real playtest. the balance is a first pass tuned against the bot. install, update and
sound need a real device.
