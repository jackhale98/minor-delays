# The Red Line, drafts

Nothing here is in the game. The folders are laid out like the project's own, so a file moves to the same path when it's wanted.

- `colors.txt`: what the line adds to `art/palette.txt` and `art/shades.txt`. The paint leans to orange and growth leans to purple. In the dark it goes brown, and growth doesn't.
- `art/places/red-plain/`: a plain platform. The game has this one now, for the stations in the tunnels.
- `art/places/red-car/`: the car. Its pieces have the Orange car's names and sizes, so `art/places/orange-car/kit.json` fits. `folded` is a bay with the seats taken out. It's drawn from memory and not from a photo.
- `art/things/`: the post, the seats, and the three things that roll.
- `art/shells/`: what growth wears. They have every pose the crawler, lamp-eater, door-holder and feeder ask for, and go on with the code that's there now. In `content/lines/red/places.json` they're `"crawler": "box"`, `"lamp-eater": "lampshade"`, `"door-holder": "fridge-door"` and `"feeder": "power-strip"`.
- `ideas/basement/`: the boss that opens the line, in the bargain basement at Downtown Crossing. These are the rough ones, for trying the fight with. The finished ones are below.
  - `customer.txt`: four of them on each other's shoulders in one big wool coat in a loud check. The coat never opens. It stays buttoned up, and the others look out between the buttons.
  - `polisher.txt`: the floor polisher the jumper cables start. Dead, running, and about to go left, right or toward you. Its handle tips the way it's going, and its lamp shines there first.
  - `room.txt`: a wall and a floor to look at it in.

  In both drawings, `foot` is the column and row of its middle on the floor.

  | In pixels | Top above the floor | Coat on the floor | Farthest an arm gets from its middle |
  | --- | --- | --- | --- |
  | `full` | 168 | 200 wide | 187, and 213 in the swing |
  | `off-25` | 157 | 212 wide | 187 |
  | `off-50` | 125 | 240 wide | 189 |
  | `off-75` | 99 | 272 wide | It keeps them on the coat |

  The last three have the ticket in the hat, which is the top 14 of those. She's 25 high. At 568x260 the room is 568 wide, and the coat takes about a third of it at full price.

  | Pose | What it's for |
  | --- | --- |
  | `asleep` | Before the fight. It stands at the back among the racks, 106 high |
  | `walking` | The bottom one does the walking |
  | `about-to-swing` | The bag's up, and all four look at the floor where it'll land. Nothing's over that bit of floor, so there's room for a mark |
  | `swing` | The bag lands between 160 and 210 from its middle |
  | `wobbling` | The polisher has hit the bottom one |
  | `in-a-heap` | When it's hurt. They're dazed, not beaten, and one's already feeling for the coat |

  The poses are only drawn at full price. The signs on the wall say the same as the ticket: SALE, then 25% OFF, 50% OFF and 75% OFF.

## The plain platform out of doors

`art/places/red-open/` is what the line's ten stations in the open show until they've rooms of their own. Its `kit.json` has a layout for each station, by its id. The things in it are in `art/things/`: the post is `column-red-open`, and what's been left is `left-plant`, `left-cage`, `left-tv` and `left-rug`. `art/places/red-car/windows.json` says what's behind it, and borrows the sky and the town from the Orange Line's car. All of it is on the branch `claude/red-outdoors` too, with the code it needs.

What's across the track comes in pieces 130 wide, one between each two posts, in any order: `railroad`, `across` and `across-bench` (the railroad's own platform), `bridge` (the foot of a footbridge), `bank`, `brick`, `brick-pipe`, `screen` and `railing`. The last two are for up on a viaduct. Over her there's the canopy, `roof`, which can stop, start or have a hole in it, or `slab`, which is the underneath of a garage. The floor's concrete edged with brick, or brick edged with concrete. Don't mix those two on one platform. A sign only goes where there's nothing behind it to cover.

| Station | Across the track | What's been left |
| --- | --- | --- |
| Braintree | railroad, footbridge, armchair, railroad | rug, plant |
| Quincy Adams | railroad, brick, bench, brick, under a garage | birdcage |
| Quincy Center | brick, armchair, railroad, brick, under a garage | plant, television |
| Wollaston | bank, railroad, bank, bench | television |
| North Quincy | railroad, armchair, railroad, footbridge | plant |
| Ashmont | bank, brick, brick, railroad | birdcage, rug |
| Savin Hill | footbridge, railroad, railroad, bank | rug |
| JFK/UMass | bench, railroad, brick, railroad | birdcage, television |
| Fields Corner | railing, screen, railing, screen | plant, rug |
| Charles/MGH | screens all along | television |

- **Known, from reading about them:** the railroad's single track runs beside North Quincy, Wollaston and Quincy Center, which all opened in 1971, and there's a railroad platform at Quincy Center. Quincy Adams is under its garage, and Quincy Center was too. Wollaston's on a low bank, and its canopy only covered the middle. Charles/MGH is up in the air at the end of the bridge. Ashmont's below the street. JFK/UMass has patched concrete, brick piers and a roof with a red edge.
- **Guessed:** the brick floors, the post, the shape of the fences and the walls, the bank at Savin Hill, and that Fields Corner is up on a viaduct with flat roofs beside it.
- **Something to read:** the shared room has its spot on the floor, so it's a sheet, or a journal on a crate or a drum. `notice-board-small` fits the post as it's drawn, and needs the spot moved to the post.

## The customer, finished

`art/places/bargain-basement/` has everything the fight draws, in the shapes the game loads now. Every drawing in a place shares one list of names, so it doesn't matter which file one is in. No new colors. It's 139 drawings and the room: 1.9 MB of text, and about 210 KB zipped. What's in the game now is 42 KB zipped, so that's what it costs.

### Putting it in

- Everything that faces a way faces right. It's turned round for left.
- The ticket on its hat is a drawing of its own, and goes on last, or it'd read backward when it's turned round. `ticket` in a pose is where the ticket's `foot` goes. At 75% it's a third smaller.
- These poses don't need the code's lean: it's in the drawings. `price-0` to `price-2` still want the bob while it walks, and `wobble` still wants the lean.
- Swirls for eyes mean it can be hurt, and nothing else does. They're in the heaps, in `price-1-dizzy`, and in `beaten-0` as it goes. Everywhere else its coat's shut and its eyes are ordinary, out of breath included.
- `price-1-dizzy` and the heaps have their own white stars, so the yellow ones can go.
- `small-trips-1` has its own shadow, ahead of its foot, so the code's can be left out there.
- A blow comes down on the side the bag's on. Turn the pose round to put `cuff` on that side.

### What the notes in a drawing mean

| Note | What it is |
| --- | --- |
| `foot` | Its middle, on the floor |
| `cuff` | Where the arm with the bag comes out |
| `hand` | On a bag, where the fist goes |
| `ticket` | Where the ticket's `foot` goes |
| `top`, `eyes` | The middle of the eyes under its hat, and of each pair between its buttons |
| `swirls` | Three numbers for each swirl: across, down, and which size |

### The arm

The code still draws it, from `cuff` to the fist. In order:

1. The arm, as three passes along the curve and a line round it: `k` a pixel bigger than the arm, `d` the whole width, `p` at three quarters, up and to the left of the middle by a fifth of the width, and `P` at a third, farther up, with gaps.
2. The bag, by its `hand`.
3. `fist`, in place of the two ovals.
4. `sleeve-up`, `-up-right`, `-right`, `-down-right` or `-down`, on `cuff`, whichever's nearest to the way the arm sets off. Don't leave it out. It covers the end of the arm, which is a blunt pink stump without it. The last one's slap has `sleeve-small-` ones.

On the charge there's no sleeve. It's the back one's arm, out through the gap it looks from.

### How many frames, and for how long

In seconds. Where it says how long the blow's warned, that's what the code does now.

| Drawing | Frames | How long each one shows |
| --- | --- | --- |
| `asleep` | 1 | Until she wakes it |
| `wakes-0` to `-2` | 3 | It looks for the first 2, then 1.2 each while it gets up, then `price-0` |
| `price-0`, `-1`, `-2` | 1 each | Between blows |
| `price-N-up` | 1 each | While the blow's warned, with `bag-up` |
| `price-N-down` | 1 each | From when the bag starts down until it's dragged: 0.17 with `bag-falls`, 0.12 with `bag-lands`, 0.18 with `bag-lies` |
| `price-N-back` | 1 each | While the bag's hauled back, with `bag-drags` |
| `price-0-stomp-0` to `-2` | 3 | The first until there's 0.25 to go, the second for that 0.25, the third for 0.3 |
| `price-1-spins-0` to `-3` | 4 | A quarter turn each, 0.14. Pick by where the bag is: right, toward us, left, behind it. `bag-out` at the sides, `bag-falls` toward us, `bag-up` behind, with the arm drawn before the coat |
| `price-1-dizzy-0`, `-1` | 2 | 0.35, turn about, with `bag-lies` |
| `price-2-aims-0`, `-1` | 2 | 0.12, turn about, until it's picked its lane |
| `price-2-sure` | 1 | The last 0.65 before it goes |
| `price-2-runs-0` to `-3` | 4 | 0.07, round and round, with `bag-drags` behind it on the floor |
| `small` | 1 | Between turns, once it has its breath back |
| `small-runs-0` to `-3` | 4 | 0.08, round and round |
| `small-slaps-0`, `-1` | 2 | The first while it's warned, with `palm-0` 60 up and 14 back from `cuff`. The second for 0.3, with `palm-1` on the floor |
| `small-hauls-0`, `-1` | 2 | 0.09, turn about, for the 0.9 it's warned |
| `small-trips-0`, `-1` | 2 | 0.25 each, then `heap-3` |
| `small-puffs-0`, `-1` | 2 | 0.3, turn about |
| `coat` | 1 | Under the last one, always. It's as big as the floor it covers |
| `coat-pulled-0`, `-1` | 2 | 0.45 each while the haul's warned |
| `coat-goes-0`, `-1` | 2 | 0.1 each, and then there isn't one until the last one's back on its feet |
| `wobble-0` to `-2` | 1 for each size | 0.5 |
| `heap-0` to `-3` | 1 for each size | As long as it's down. The swirls turn, see below |
| `leaves-0`, `-1`, `-2` | 3 each | The first for 0.35 as it decides, then the other two at 0.12, turn about |
| `spill` | 1 | From 75% off to the end, where the heap was. Same `foot` as the heap |
| `beaten-0` to `-3` | 4 | 0.25, 0.15, 0.2, and then the last one stays, on top of `coat` |
| `sold` | 1 | Where it used to stand asleep, if she comes back |
| `polisher-dead` | 1 | Until somebody starts it |
| `polisher-starts-0`, `-1` | 2 | 0.07, turn about, for the 0.8 it strains at its cord |
| `polisher-goes-0`, `-1` | 2 | 0.1, turn about |
| `polisher-spent` | 1 | 0.6 after it hits something |
| `polisher-home-0`, `-1` | 2 | 0.1, turn about, all the way back. Its lamp's dim, so it can't be taken for one that's coming |
| `sign-sale`, `-25`, `-50`, `-75`, `-sold` | 1 each | The sign on the wall, hung from row 14 |
| `sign-turns-0`, `-1` | 2 | 0.08 each as the price changes, twice round |
| `marked-25`, `-50`, `-75` | 1 each | The big ticket slapped on at a markdown, 1.5 |

### Its eyes

`price-N` and `price-N-up` have `top` and `eyes`. Put `top-` and `pair-` there, `far-left`, `left`, `down`, `right` or `far-right`, whichever's nearest to where the blow's going to land. At full price its head's off the top of a small phone, and the pairs between its buttons are what's left to see.

`swirl-5`, `-7`, `-8` and `-9` are four quarter turns each, 0.12 a turn. Put each on its `swirls` note. If that's too much, the ones already drawn can stay still.

### Who leaves

They walk to the stairs, at 96 across and 107 down, and go up into the dark. It's while the ticket's being slapped on and the rest are getting up. From then on the heap has to be the next one, `heap-1` at 25% off. The code draws the one before, all the time it's marked.

Out of the coat they're the growth she's been fighting all along: low and round, with feelers underneath. They don't walk upright and they don't have arms. They're the same in the heaps. Only the last one keeps its arms, because it's still trying.

- At 25% off, `leaves-0`: this one has a boot on its back, with the price still on it. The boot tips with each step.
- At 50% off, `leaves-1`: this one's under a lampshade.
- At 75% off, `leaves-2`: this one's under the bag. That's why there isn't one any more, and why what was in it is on the floor.

What drops out and goes for her is still a crawler, and that's as it was.

### The room

`room.txt` and `kit.json`. The wall's 568 wide, with the stairs, a rack, a mirror, a bin, a rack, a table and the till. A stock room goes off past each end, so nothing stops in the middle of anything. It goes dark by `art/shades.txt` like every other place.
