# Stairs

For whoever builds these in. Numbers were checked against main at 49dcb46f. `content/` and `art/` here are laid out like the game's own. Only what's named below goes with these stairs; the rest is State and the break room.

See them with `node scripts/drafts.ts drafts/stairs n-`.

## Stairs down out of a room

All `stairs-down` in the room's `things`. The drawing comes from the kit's `looks`, and the arrow and stripe are in the line's color. The box is `[left, top, right, bottom]`. It leaves the right end open, and that's the way in.

| Room | Drawing | Thing at | `box` | `up` at, reach | `start`, was | `start`, now |
|---|---|---|---|---|---|---|
| `art-gallery` | `stairs-down-wood` | 42, 168 | 0, 130, 80, 182 | 90, 160, 20 | 77, 166 | 114, 166 |
| `assembly-line` | `stairs-down` | 42, 198 | 0, 160, 80, 212 | 90, 190, 20 | 90, 190 | 114, 190 |
| `busway` | `stairs-down` | 42, 198 | 0, 160, 80, 212 | 90, 190, 20 | 80, 196 | 114, 196 |
| `causeway` | `stairs-down` | 42, 198 | 0, 160, 80, 212 | 90, 190, 20 | 118, 180 | the same |
| `cleared-land` | `stairs-down-concrete` | 42, 198 | 0, 160, 80, 212 | 90, 190, 20 | 80, 190 | 114, 190 |
| `crossing` | `stairs-down` | 42, 198 | 0, 160, 80, 212 | 90, 190, 20 | 80, 196 | 114, 196 |
| `dump` | `stairs-down-concrete` | 42, 198 | 0, 160, 80, 212 | 90, 190, 20 | 90, 190 | 114, 190 |
| `entrance-hall` | `stairs-down` | 42, 162 | 0, 124, 80, 170 | 90, 154, 20 | 82, 140 | 114, 162 |
| `glass-hall` | `stairs-down` | 42, 162 | 0, 124, 80, 170 | 90, 154, 20 | 66, 140 | 114, 140 |
| `market` | `stairs-down` | 42, 198 | 0, 160, 80, 212 | 90, 190, 20 | 96, 184 | 114, 184 |
| `racetrack` | `stairs-down-track` | 230, 147 | 188, 109, 268, 156 | 278, 139, 20 | 236, 152 | 302, 152 |
| `showroom` | `stairs-down-wood` | 42, 198 | 0, 160, 80, 212 | 90, 190, 20 | 96, 184 | 114, 184 |
| `streetcar-loop` | `stairs-down` | 42, 198 | 0, 160, 80, 212 | 90, 190, 20 | 100, 184 | 114, 184 |
| `test-track` | `stairs-down` | 42, 198 | 0, 160, 80, 212 | 90, 192, 18 | 90, 190 | 114, 196 |
| `underpass` | `stairs-down` | 42, 198 | 0, 160, 80, 212 | 90, 190, 20 | 90, 180 | 114, 180 |

`brook` goes up instead: `stairs-up-stone`, from its kit's `looks`. Its spot, way in and start stay as they are.

## What's in the way

| Room | What | So |
|---|---|---|
| `entrance-hall` | **The bell, at 83, 96.5, was over the old way in, and so was its button** | The stairs move to the front of the room, and the bell and bench have the wall to themselves |
| `entrance-hall` | **The first patch of light runs into the stairs** | `shines` stops at 142, 136 first, not 130, 136 |
| `test-track` | **The page, at 118, 168.5, is at the way in** | The page moves to 128, 168.5 and its button to 128, 178. The way in is a little smaller |
| `glass-hall` | **The way out that gets nailed up has moved** | `out` in `glazes` is 90, 154 |
| `glass-hall` | The orange tree, at 28, 105, is behind the stairs | It can still be reached, from the right. Nothing moves |
| `causeway` | The find, at 44, 104 | Clear |
| `dump` | The page, at 60, 88, and the heap at 128, 154 | Clear |
| `market` | The crates end at 142, and the stairs' box starts at 160 | Clear. The rail is drawn over the front of them, from 126 down |
| `racetrack` | The page, at 330, 148 | Clear, and she starts just outside its button |

## Stairs on the platforms

They stand at the `down` use of whichever platform it is, as now: 512, 114, or 640, 114 in `both-tracks-lit`. No platform room changes.

| Station | Door | `box` in `content/beyond` |
|---|---|---|
| `place-astao`, `place-ccmnl`, `place-forhl`, `place-grnst`, `place-haecl`, `place-jaksn`, `place-masta`, `place-north`, `place-rcmnl`, `place-rugg`, `place-sull`, `place-welln` | `stairs-up` | none |
| `place-bomnl` | `entrance-stairs` | none |
| `place-gover` | `stairs-up-streetcar`, was `stairs-up` | none |
| `place-aqucl`, `place-mlmnl`, `place-sbmnl` | `stairs-below`, was `stairs-down` | 488, 60, 568, 127 |
| `place-wimnl` | `park-stairs` | 488, 60, 568, 127 |

The boxes only fit platforms 560 wide with the way down at 512, which is all these four have. The nearest find on any platform is at 420, 156, in `steam-engine-lit`, so nothing's in the way.

## Files

| File | |
|---|---|
| `art/things/`: `stairs-up`, `stairs-down`, `entrance-stairs`, `park-stairs` | In place of the game's own |
| `art/things/`: `stairs-down-concrete`, `stairs-down-track`, `stairs-down-wood`, `stairs-up-stone`, `stairs-up-streetcar`, `stairs-below` | New |
| The `door` note in the platform ones | How far to each side of the spot the way in goes. `tests/nests.test.ts` reads it |
| `content/things/`: `stairs-up-streetcar`, `stairs-below` | New. Size 14 and solid |
| `art/places/`: `art-gallery`, `brook`, `cleared-land`, `dump`, `racetrack`, `showroom` | Only `looks` is new in each `kit.json`. Add that line and leave the rest |
| `content/rooms/`, the 15 above | Only what's in the tables is new. Change those numbers and leave the rest |

## Arrows and code

The patches are in `scripts/drafts.ts`, which draws with them.

| Where | Now | Change |
|---|---|---|
| `#wayIn` in `src/drawing/scene.ts` | An arrow under the door, pointing up | Where the door has a box, it's at `box[0] - 14`, `y - 9`, pointing right. Under the door is a wall |
| The arrow out of the right end, in `src/drawing/scene.ts` | Halfway down the end of the platform | At y 152 where there's a box, so it's in front of the stairs |
| `signs` in `src/drawing/beyond.ts` | The way back is at the top of the room, over the `up` use | It moves right with the use. Nothing to change, but look at it in each room |

## Tests that count on the old ones

| Test | Why |
|---|---|
| `tests/beyond.test.ts`, "a way in that's a building" | It takes the first place with a box. That was Orient Heights, and now it's Aquarium |
| `tests/parts/charges.test.ts`, the road roller, two of them | They put her at 14, 170 and a nest at 60, 148. The stairs are there now |
| `tests/parts/escalates.test.ts`, "she can always get to the end" | It puts its own stairs in `glass-hall`, right up against these. They need somewhere else to go |
| `tests/parts/shoves.test.ts`, "she can always get to the end" | It puts its own cart in the corner behind the stairs in `art-gallery`, and she's shut in with it |
