# More monsters

*Suggested. Nothing here is in the game, and the owner picks from the drawings first.* The rough drawings are in `rough/monsters/`. To see them, run `npm run dev` and open `/rough/monsters/?show=kinds`, `?show=lines`, `?show=faces` or `?show=scene`.

## How they vary

A monster is up to three things put together:

- **Kind:** the creature. How it moves, how it hurts you, how much it takes, and its body in every pose.
- **Shell:** what it's wearing. It only changes the look. Each line picks its own.
- **Twist:** one small change to how it plays. It always sticks out of the top of the shell, so you can see it before it matters.

Each is its own drawing, and they're put together as the game loads. What comes out is an ordinary drawing, so the code that draws growth now needs no changes for it.

**A shell never changes the fight.** The kind keeps its size and its timing whatever it has on. Shells for one kind also share a job, so you know the creature in any of them: a crawler's caps its back, a lamp-eater's lights up, a door-holder's is a door, and a feeder's shows whether it's feeding.

### A new line

Draw a shell for each kind that should look different, then name them in the line's `places.json`, beside `madeOf`:

```json
"wears": { "crawler": "camera", "lamp-eater": "screen", "door-holder": "door-orange", "feeder": "battery" },
"twists": { "live": 0.2 }
```

It goes on each stretch, so a line can change partway. A line can also repaint another line's shell: the Blue Line past Airport borrows the Green Line's pantograph and paints it blue. A kind the line doesn't mention wears its usual shell, which is how the eel and the nest stay as they are until someone draws them more. A door-holder needs its own line's door, so it stays off a line that hasn't got one.

### What each line wears

It comes from how the line is built and powered, as in the plan's [Surroundings](PLAN.md#surroundings).

| | Blue | Orange | Green |
| --- | --- | --- | --- |
| Why | Third rail in the tunnel, overhead wire past Airport | New cars with screens and cameras that still work | Overhead wire, trolleys |
| Crawler | Insulator, as now | Security camera | Hanger off the overhead wire |
| Lamp-eater | Tunnel lamp, as now | Information screen | Headlight |
| Door-holder | Sliding door | Sliding door, with its warning light | Folding door |
| Feeder | Knife switch, then a pantograph | Battery | Pantograph |

Sources: screens, cameras and door warnings on the Orange Line's cars from [Mass Transit](https://masstransitmag.com/rail/vehicles/article/21037765/crrc-debuts-new-orange-line-rail-cars) and [Metro Magazine](https://www.metro-magazine.com/news/mbta-crrc-roll-out-first-pair-of-orange-line-railcars); the Green Line's wire, pantographs and folding doors from Wikipedia's pages on the [line](https://en.wikipedia.org/wiki/Green_Line_(MBTA)) and its [Type 7](https://en.wikipedia.org/wiki/MBTA_Kinki_Sharyo_Type_7) cars. The shells are drawn from what those things usually look like, not from photos of these ones. Check them against photos before they're final.

### Twists

Three to start. One monster has one at most.

| Twist | What you see | What it does | Where |
| --- | --- | --- | --- |
| Leaky | Water spraying out | Leaves puddles, which carry current | Blue, in the tunnel |
| Live | A sparking wire | The floor goes live for a moment where it dies | Orange, Green |
| Roommates | A second one looking out of the top | When the first dies, the other climbs out | Any line, when the real train is packed |

### What stays the same

- **The four now.** The crawler and the lamp-eater have been split into creature and shell. Put back together, they match today's drawings to the pixel in every pose, and a test checks it.
- **Saves.** Ids don't change. The shell is worked out from the line and place, so it's never saved. Saves are made at a lit platform with no growth in it, so a twist isn't either.
- **Reports.** `hurtBy` still counts by kind. A twist gets its own count beside it, such as `crawler/live`, so balancing can see both.
- **Asleep, hurt and dying.** The creature's drawing says where its shell goes in each pose and how it's held. Asleep, it's pulled down over them. Hurt, it's knocked loose. Dying, it comes off and is left on the floor.
- **Rust** colors the shell and leaves the creature pink. **Fire** burns on the creature, with the shell in front. **Thrown** by the brakes, they stay together until they land, then use the hurt pose.

## Five new kinds

You only fire standing still, and the rivet gun picks its own target. Each of these makes a different answer the right one. Minutes are from home by train.

| Kind | What it does | What beats it | From |
| --- | --- | --- | --- |
| **Small fry** | Five or so in a line, each holding on to the one in front, walking where you walked. One hit each. | Lead them round, then use Ring | 2 min |
| **Pickpocket** | Grabs cells, cards and Bait off the floor and runs. With nothing to take, it takes your charge. Never costs you health. Everything it took falls out when it dies. | Run it down, or let it steal Bait | 5 min |
| **Door-holder** | Walks at you behind a train door. Shots at the front bounce off. It lifts the door over its head to hit you, and is open while it does. | Dash past and shoot its back, or turn it round with Bait | 7 min |
| **Feeder** | Runs a cord to another monster and mends it. With nobody to feed, it swings the plug at you. | Dash through the cord, then kill it first | 9 min |
| **Straphanger** | Goes hand over hand along the rail, out of reach. Stand still and it stops over you, lets go with one hand and drops a loudspeaker. Its shadow grows where that'll land. Then it climbs down to get it. | Stand still to draw the drop, step away, then fire while it's down | 12 min |

**Which go well together**

- Small fry with a lamp-eater: the line keeps you walking and the spit makes you choose where.
- A pickpocket with anything that drops cells, so there's something to race it for.
- A door-holder in front of a lamp-eater. The gun aims at the nearest, so the door soaks it up.
- A feeder on a door-holder is the hardest pair here. Save it for the far ends.
- A straphanger with crawlers, which are waiting where you step to.

**Between lines.** Every line has them all in the end, but one turns up sooner on each: the eel on Blue, the door-holder on Orange, the straphanger on Green.

## What the rules would need

Each is a part any monster could use, so no kind is named in the code.

- Following the one in front, and following your trail
- Picking things up, carrying them and dropping them
- Blocking hits from the front, except in some poses
- A line between two monsters that mends one and breaks when you dash through it
- Being out of reach until it comes down, with a shadow that grows where it'll land
- For twists: something left behind as it walks, and something that happens when it dies

## Not settled

- **Aiming at a straphanger.** The gun should skip it while it's up there, and that has to be clear without a word about it.
- **Losing things to a pickpocket** could annoy more than it amuses. It needs playing.
- **The feeder's cord** has to stand out in a crowd on a small phone.
- **How cute they are.** The four in the game have plain eyes and no mouths, and so do the new ones now. `?show=faces` has the feeder, the door-holder and the straphanger both ways.
- Only the crawler, lamp-eater, door-holder and feeder have a shell for each line.
- The drawings use the three greens from the branch that draws the Green Line's streets. They aren't in this branch's palette, so that one goes in first.
