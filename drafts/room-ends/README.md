# Where the floor stops, and three sets of stairs

For whoever builds this in. It's drawn on `claude/new-stairs` at 8bb3ab59. The files are laid out like the game's own. No code changes. The only change to a room's floor is the racetrack's stairs, which move down 6.

## The ends of the rooms

Each `art/places/<theme>/ends.txt` goes in as it is. Then the room's entry in that theme's `kit.json` gets:

```json
"ends": { "wall-left": "end-left", "wall-right": "end-right" }
```

Each drawing is the one that's there now with something in front of it, and it starts right where the floor stops. The old `wall-left` and `wall-right` can go from those themes once these are in, except `wall-right` at the beach and the pier.

| Theme | Room | Size | What's there |
|---|---|---|---|
| `testtrack` | `test-track` | 160 x 222 | A buffer over the rails, then old tires lashed in stacks. Dark past them |
| `dump` | `dump` | 160 x 266 | The dump itself, going up, with the newest of it along the front |
| `causeway` | `causeway` | 160 x 222 | The street's own barriers with lamps on, and the hole they're there for |
| `market` | `market` | 160 x 222 | Crates, boxes and a cart with a cloth over it. Dark past them |
| `underpass` | `underpass` | 160 x 222 | The wall the road comes down on, and a fenced lot past it |
| `plant` | `assembly-line` | 160 x 222 | Cages of wheels. Dark past them |
| `crossing` | `crossing` | 160 x 222 | The same boards as now, closed up all the way down. Dark past them |
| `shore` | `beach` | 160 x 212 | Left only, `end-left`: dune fence |
| `pier` | `pier` | 100 x 180 | Left only, `end-left`: lobster traps |

The left ends show on a phone with a notch on that side. Without one, the picture stops at the edge of the room.

### Which rooms had it

The five that were asked for, at both ends. And then:

- `assembly-line`: both ends. The floor and the wall carried straight on.
- `crossing`: both ends. There were boards, but with gaps she could have walked through.
- `beach` and `pier`: the left end. On the right there's the sea.

Not drawn, because they're only weak: the right of `park-garden` and `park-low`, where the grass goes into brush bit by bit and there's no one place it stops. `midway` has a thin post and rope on both sides, which does stop you. When the right side is a way out, the rope's gone.

Every other room has something there already. For the mazes under Aquarium, in the mill and in the park, that's from their drawings and not from standing in each one.

## The stairs

**Wood Island.** `art/things/park-stairs.txt` replaces the one that's there. Only the notes are new: `out`, `dusk` and `night`, like the gates at the beach and the racetrack have. The day's the same as it was.

**Aquarium.** `[stairs]` in `art/places/flooded/stairs.txt` replaces `[stairs]` in `walls.txt`. Don't add the file as well, or there are two drawings with one name. It's the same bay turned round, and its two lights have moved with it: `bulb 35 20 46 69 44 34`. `Go up` stays where it is.

**The racetrack.** The stairs move down 6, and the drawing stays as it is. In `content/rooms/racetrack.json`:

| | Now | Then |
|---|---|---|
| `stairs-down` `y` | 147 | 153 |
| its `box` | 188, 109, 268, 156 | 188, 115, 268, 162 |
| `up` `y` | 139 | 145 |

The posts of the rail end at row 110 and the stairs start at 113, so there's grass between them. A railing of their own would have stood in front of the track, where the horses come from.
