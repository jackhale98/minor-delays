# The old streetcar loop at Maverick

For whoever builds this in. It's drawn for `buried-loop` as it is on `claude/maverick-loop` at 0cf67429: 372 wide, floor from 78 to 208, rails round `[98, 6, 272, 156]`. The files are laid out like the game's own.

`src/drawing/parts/rolls.ts` here is that branch's file with these drawings in it instead of the plain shapes. Take it as it is, or as a list of where everything goes. No rule changes.

## The place

New theme, `art/places/maverick-loop/`, in `walls.txt` and `kit.json`.

| Drawing | Size | Goes at |
|---|---|---|
| `wall` | 372 x 78 | The whole back wall. Arches 68 x 52, middles at 98, 185 and 272, posts at their edges. `~` is a hole |
| `floor` | 372 x 144 | From 78 down |
| `rails` | 230 x 102 | 70, 78, in the kit's `also`. The whole curve, 16 between the rails, so nothing's drawn piece by piece |
| `wall-left`, `wall-right` | 100 x 222, 150 x 222 | The ends |

The heads of the arches curve down 9 rows at the sides. So what's behind them has to be drawn before the wall, in `past`, and not on top of it in `wall`.

## What's in it

All in `art/things/`. Each goes by the middle of its bottom edge, as the game's things do. `c` is the middle of the truck, `top` is 78. The nest stands at `c.x, c.y - 2`.

| File | Size | Frames | Goes at |
|---|---|---|---|
| `loop-behind` | 294 x 52 | `whole` | 185, `top`. The rail's on it, 6 rows up |
| `truck-past` | 50 x 46 | `whole`, the same either way round | How far along it is, `top - 6` |
| `flat-truck` | 50 x 24, or 26 rocking | `still`, `roll1`, `roll2`, `rock-left`, `rock-right`, `ready`, `empty` | `c.x, c.y`. Its `foot` is 11. The deck is 16 rows, and the bars to push it by stand 8 over that |
| `nest-straining` | 43 x 36 | `1` to `4`, and `worn-1` to `worn-4` for a nest below half | `c.x + rock, c.y - 2`, over the nest |
| `open-mark` | 48 x 44, bar 46 x 5 | `on`, `blink`, `bar` | Posts `c.x, c.y - 3`. Bar `c.x, c.y - 50`, cut short from the right |
| `open-corners` | 64 x 56 | `1` wide to `4` nearly shut | `c.x, c.y + 5`. The other idea for the same thing |
| `truck-stop` | 68 x 26 | `whole` | `c.x, c.y + 13`, for the stop at either end |
| `truck-way` | 8 x 7 | Eight ways, `right` to `up-right`, and `lit-` for each | On the rails, `y + 4`. Skip it above `top + 3` |
| `arch-lit` | 78 x 58 | `empty`, `filled`, `full` | The arch's middle, `top`. `filled` goes over `empty`, only its bottom 0 to 50 rows. `full` from nine tenths of the way |
| `truck-shadow` | 58 x 8 | `whole` | `c.x, c.y + 13`, at 0.4 |
| `arch-dust` | 20 x 20 | `puff1` to `puff3`, 0.15 seconds each | 185, `top + 10` |
| `stairs-up-loop` | 280 x 125 | `whole` | 42, 205 |

- The truck's bars turn yellow in `ready` and the `rock-` frames. They're only for one that's straining, because that's where to push.
- There's no pink on the straining door, and the eyes at its slits are gone. The light covers them.
- Of the two open marks, use the posts. They say how long is left, and the corners cross the health bar. The corners do match the marks on the floor.
- Those yellow marks aren't shaded by the dark. They're drawn as they are, under the dark, as the plain ones were.

## The room file

| | Was | Now |
|---|---|---|
| `theme` | `loop` | `maverick-loop` |
| `start` | 84, 174 | 112, 190 |
| `up` at, reach | 54, 130, 28 | 80, 194, 20 |
| Stairs | `stairs-up` at 54, 146 | `stairs-up-loop` at 42, 205, `box` 0, 132, 64, 212 |

- The stairs take 64 of the 372 along the front left corner, and 76 back from the front edge. The post of the sign stands at 71 and isn't solid.
- The left truck is from 81 to 131 across and its floor ends at 120. The rails are nowhere nearer than 104 across, from 132 down. So there are 17 clear beside the truck, and 40 beside the rails.
- They're a thing of their own, in `content/things/`. If this room gave `stairs-up` a `box`, `tests/rooms.test.ts` would want one in `brook` as well.
- `buried-loop` can come out of `art/places/loop/kit.json`.

## The sign

There aren't any words. Nothing I found says what the signs down there said, or what color the tile was. So there's a bare patch with four bolts, where one was. The buff tile and the slate blue band are made up, to look like neither Scollay Square nor the Blue Line.

What is known: the station opened in April 1924 with the streetcar loop in it, and the last streetcars used it on January 4, 1952. That's from [Maverick station](https://en.wikipedia.org/wiki/Maverick_station).
