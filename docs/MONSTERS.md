# Monsters

How growth is put together, and what each of the newer kinds does. To try any of them in a car, add `?test` to the game's address, open the map and choose **Monsters**.

## How they vary

A monster is up to three things put together:

- **Kind:** the creature. How it moves, how it hurts you, how much it takes, and its body in every pose. `content/enemies/` and `art/enemies/`.
- **Shell:** what it's wearing. It only changes the look. Each line picks its own. `art/shells/`.
- **Twist:** one small change to how it plays. It always sticks out of the top of the shell, so you can see it before it matters. `content/twists/` and `art/twists/`.

`src/art/wear.ts` puts them together. What comes out is an ordinary drawing, so the code that draws growth doesn't know there were ever three.

**Growth has eyes and no mouths.** That goes for all of it: the ones that walk, and the ones in the walls, in the windows of a train or behind a gate. What it's doing shows in its eyes, its legs and what it's wearing.

**A shell never changes the fight.** The kind keeps its size and its timing whatever it has on. Shells for one kind also share a job, so you know the creature in any of them: a crawler's caps its back, a lamp-eater's lights up, a door-holder's is a door, and a feeder's shows whether it's feeding.

### A new line

Draw a shell for each kind that should look different, then say who wears what in the line's `places.json`, beside `madeOf`:

```json
"wears": { "crawler": "camera", "lamp-eater": "screen", "door-holder": "door-orange", "feeder": "battery" },
"twists": { "live": 0.2 }
```

The first stretch says what the whole line wears, and a later one only names what's different, so a line can change partway. The Blue Line past Airport only names a feeder's pantograph, which is the Green Line's painted blue. `twists` is the share of growth that has each one. It isn't carried over, so each stretch gives its own.

The checks stop the build if a line leaves out a kind that needs something to wear, if a shell doesn't fit, if a drawing is missing a pose, or if a twist has no file.

To retire a kind or a twist, put `"hidden": true` in its file. Nothing else has to change.

### What each line wears

It comes from how the line is built and powered, as in the plan's [Surroundings](PLAN.md#surroundings).

| | Blue | Orange | Red | Green |
| --- | --- | --- | --- | --- |
| Why | Third rail in the tunnel, overhead wire past Airport | New cars with screens and cameras that still work | Everybody was moving out, and it got into the boxes | Overhead wire, trolleys |
| Crawler | Insulator, as now | Security camera | Cardboard box, upside down | Hanger off the overhead wire |
| Lamp-eater | Tunnel lamp, as now | Information screen | Lampshade, lamp still on | Headlight |
| Door-holder | Sliding door | Sliding door, with its warning light | Fridge door, magnets and all | Folding door |
| Feeder | Knife switch, then a pantograph | Battery | Power strip | Pantograph |

A small fry has a fuse on its head, a pickpocket lives in a farebox and a straphanger carries a loudspeaker, on every line so far. The eel and the nest wear nothing. The Green column has its drawings and waits for the line.

Sources: screens, cameras and door warnings on the Orange Line's cars from [Mass Transit](https://masstransitmag.com/rail/vehicles/article/21037765/crrc-debuts-new-orange-line-rail-cars) and [Metro Magazine](https://www.metro-magazine.com/news/mbta-crrc-roll-out-first-pair-of-orange-line-railcars); the Green Line's wire, pantographs and folding doors from Wikipedia's pages on the [line](https://en.wikipedia.org/wiki/Green_Line_(MBTA)) and its [Type 7](https://en.wikipedia.org/wiki/MBTA_Kinki_Sharyo_Type_7) cars. The shells are drawn from what those things usually look like, not from photos of these ones. Check them against photos before they're final.

### Twists

One monster has one at most. Eels, nests, small fry, pickpockets and straphangers never have any.

| Twist | What you see | What it does | Where |
| --- | --- | --- | --- |
| Leaky | Water spraying out | Leaves puddles, which carry current | Blue, in the tunnel |
| Live | A sparking wire | The floor goes live for a moment where it dies, after a ring shows where | Orange |
| Roommates | A second one looking out of the top | When the first dies, the other climbs out, weaker | Any line, when the real train is packed |

### What stays the same

- **The four there were first.** The crawler and the lamp-eater were split into creature and shell. `tests/first-four.test.ts` checks that all four still play the same.
- **Saves.** Ids don't change. The shell is worked out from the line and place, so it's never saved. Saves are made at a lit platform with no growth in it, so a twist isn't either.
- **Reports.** A twist is counted beside its kind in `hurtBy`, such as `crawler/leaky`, so balancing can see both.
- **Asleep, hurt and dying.** The creature's drawing says where its shell goes in each pose and how it's held. Asleep, it's pulled down over them. Hurt, it's knocked loose. Dying, it comes off and is left on the floor.

## The newer five

You only fire standing still, and the rivet gun picks its own target. Each of these makes a different answer the right one. Minutes are from home by train.

| Kind | What it does | What beats it | From |
| --- | --- | --- | --- |
| **Small fry** | Five in a line, each holding on to the one in front, walking where you walked. One hit each. | Lead them round, then use Ring | 2 min |
| **Pickpocket** | Picks cells up off the floor and runs, and carries off Bait. With nothing to take, it takes your charge. Never costs you health. Then it makes for a train door, which slides open for it. What it took falls out if it dies first. | Run it down, or let it steal Bait | 5 min |
| **Door-holder** | Walks at you behind a train door. Shots at the front bounce off. It lifts the door over its head to hit you, and is open while it does. | Dash past and shoot its back, or turn it round with Bait | 7 min |
| **Feeder** | Runs a cord to another monster and mends it. With nobody to feed, it swings the plug at you. | Dash through the cord, then kill it first | 9 min |
| **Straphanger** | Goes hand over hand along the rail, out of reach. Stand still and it stops over you, lets go with one hand and drops a loudspeaker. Its shadow grows where that'll land. Then it climbs down to get it. | Stand still to draw the drop, step away, then fire while it's down | 12 min |

**One that only comes with a room.** The hauler has traffic cones for horns. Two of them in a yoke pull whatever a room says they pull, and they mind nobody while they're in it. Out of it, one puts its horns down, shows where it's going and charges, as an eel does. Nothing about it says a coach or a street, so any room with the part `hauls` can have it, or name another kind. It's at North Station so far.

Two more are at Oak Grove. One gets off the train and runs for a nest with a yellow suitcase over its head, lit and sparking, and never minds her. The other pushes a luggage cart, and comes out of a nest that's had a suitcase. It tips the cart up, shows where it's going and charges, and none of its cases are lit. Any room with the part `commutes` can have them.

**Which go well together**

- Small fry with a lamp-eater: the line keeps you walking and the spit makes you choose where.
- A pickpocket with anything that drops cells, so there's something to race it for.
- A feeder on a door-holder is the hardest pair here.
- A straphanger with crawlers, which are waiting where you step to.

## Finer points

- **Five small fry take up one place in a wave**, and the others take up less than a whole one, so a wave with them in it has more in it. That makes up for how seldom some of them hurt you: without it, the bots found the far end easier than before. With it, they light Wonderland about as often as they did.
- **Small fry stay at one health** however far out they are.
- **A pickpocket never touches** a weapon, a power, a tool or anything in your pocket that you've earned. There's never more than one. It only turns up in a car with doors, which is `doors` in a line's `cars.json`, and the checks compare that with where the doors are drawn. Holding lit Bait, it waits at the door until that goes off, and takes twice the harm. The car's door opens as it gets near, so you can see where it's heading.
- **The door-holder's door** stops shots, sparks and a shove's shock from the front. The coil's set-off trail runs along the floor and gets under it, and Bait goes round it. The gun aims past a door if anything else is in reach. One standing in a train's open doorway has its back to the way out, so a few hits from in front of the doors put it out.
- **A cut cord** stays cut for about two seconds.
- **A straphanger isn't aimed at** while it's up, and only turns up in a room with `rail`. If you never stand still it gives up waiting after seven seconds and drops anyway.
- **Under a station**, those two never turn up, since there's neither a car's door nor a rail. The other three can, but not close to home: small fry need two minutes' ride, and Aquarium is one. Twists turn up at any distance. A line of small fry is still a line when you come back to a room. A leaky one leaves no puddles in deep water.
- **A rivet hits whatever's right on top of you** too, since that's where a straphanger lands.
- **Every warning** lasts at least as long as the shortest one there was before these.

The parts are in `src/rules/habits.ts`, and any monster can use them. `src/drawing/monsters.ts` draws what goes with them: cords, shadows, arms and doors.

## Bosses

A boss is a file in `content/enemies/` like any other, with `"do": "boss"`. A place says which one sleeps at the end of it, in its file in `content/beyond/`:

```json
"boss": "sleeper"
```

A room can name one itself instead, with `"boss"` and a `lair` in its own file. That's for one that's holding a platform at home. If the room has nests they come first, and if not, it wakes when she's near.

Rooms are shared, so stations with the same rooms each have their own boss, or none. The room at the end only says where one would be rooted, as its `lair`, and it needs nests. The last nest wakes it, and nothing is cleared or paid until it's dead. If the place has lights of its own and the nests are in another room, the boss is on its own at the end, wakes when she comes in, and pays by itself. A tool in the same room turns up once it's dead. It sleeps again with all its health if you leave, and the nests stay gone. `src/rules/boss.ts` has the rest.

**Stages** go by how much health is left. Each has its own turns, and says how long it rests between them, how many it takes before it slumps, how long that lasts, how dark the room gets, and how many cells it drops when it starts. With `picks`, she chooses that many powers before it goes on. With `says`, there's something to hear.

**Waking** takes `wakes` seconds, which is three bars of the bosses' tune. Any growth that's left goes into it on the first four beats. Its name comes up with the second bar, and its health fills up from there. It moves on every beat, a little further each time, and each boss has its own way of showing that. `src/drawing/waking.ts` counts the beats, and a test keeps them the same as the tune's. Nothing in the room can hurt her until it's up, and she can't hurt it. With less motion nothing shakes, and the lights and the health bar say it.

**A turn** is a list of attacks, each starting `at` so many seconds in:

- `strike`: an arm comes down on you, or with `ahead`, on where you'll be in that many seconds. With `on`, it comes down in a spot of its own: how far along from the boss, toward the far end of the room, and how far down the floor.
- `sweep`: an arm comes in from the side and runs the length of the room, along a band as `deep` as it says. It comes from the end that's farther from you, or with `back`, the nearer one. With `down`, it's that far down the floor wherever you are.
- `fire`: the dry floor smolders, then burns for as long as `burns` says. The water's the only place to be, so the room has to have some. The first one in a fight can have a longer warning, `first`, and comes on its own whatever else is in its turn.
- `surge`: all the water goes live. After a fire it waits until it's plain that the floor was what was coming. Anybody with the boots gets a charge out of it.
- `shorts`: patches of floor go live, one of them yours.
- `lean`: for one that's inside something. The chime goes, and after its warning the doors open and it's out of them for as long as it `lasts`. With `wide`, it's out of all of them, and that far to each side.
- `pour`: small growth climbs out of a door it isn't using, unless there are more than `most` about. The first one always has a cell.

One with `rides` is at the front of a train, and she's on the back of it. Its front is shut until something heavy hits it, and that's the only way in. `src/rules/runaway.ts` has the train. Only that kind can have these:

- `brakes`: the lamps come on for `warns` seconds, and then it brakes for `holds`. The `drum` rolls down its lane into the front, and so does any growth that's near enough. It throws anyone who's moving `throws` pixels along the deck, and hitting the front costs a cell. It's less in the first stage, so that one teaches it. `opens` is how many seconds the front stays open, `hit` what the drum does to it, and `thrown` what growth does, for half as long.
- `swerves`: it goes over a switch, and a signal by the track says which way. The drum goes over a lane, and so does anyone who's moving.
- `crowds`: parked cars go by along the side she's nearer, with growth reaching out of them, `deep` pixels onto the deck. They go by at the speed the train's doing, which is `pace`.
- `boards`: these kinds jump on, away from her, if there aren't more than `most` about.

All of them are marked on the floor first, and the mark is exactly what gets hit. A sweep along the very bottom is marked right off the screen, because there's no way under it. The checks stop the build if a warning is too short for someone wading to walk out of. `tests/boss.test.ts` has someone who never dashes walk out of every turn. After a fire nothing can land until she's had time to leave the water, because an arm covers a whole puddle, and it has to be possible to walk to the water in time from anywhere in the room.

**One that's on its feet** has `afoot`. A part of its room moves it and does everything it does, and its stages only say how much health each starts at. The Reading Express is one, and its part is `expresses`. It can only be hit while the car it's in goes past, or through the one door that opens when it stops. What's said and what the signs say is so at first and then only about half the time, and whoever's waiting always knows. Nothing aims at them, and shots go past them. Its light is on the right rails for long enough to walk clear of in the first stage, and to dash clear of in the last. A train that stands there never hurts her, and nor do its doors. What rolls out of them does, and where it'll go is marked first, once the door's open. It's still being tried out, so it's only on the test page.

**One that's inside something** has an `inside`: which cars, where the doors and the windows (`panes`) are, which window it waits at, and how fast its eyes go from one to the next. They're always at the door it's going to lean out of before the chime goes. It can only be hit while it's out, so every one of its turns has a `lean`, and every turn leaves somewhere clear to stand and hit it from. The tests look for that spot, and keep it out from under her thumbs. They also check that wherever several marks land at once, she could walk clear of all of them in time. Its arms go round its face and in under its chin, because its face is what she's shooting at. `leaves` is what happens to the train once it's dead: when its lights come on, when it chimes and what it says, and when it shuts its doors, starts, and is gone. The room isn't hers until then. `src/rules/inside.ts` has the rules, and `src/drawing/aboard.ts` the drawing.

**One that lives in a roof** has `roosts`, and `src/rules/roosts.ts` has the rules. Once glass over it has gone, it stays where it is until that lands. It never has more than two arms along the floor at once, counting ones its last turn left out. A sweep that would make three is left out of its turn. Its sweeps take the top of the floor or the bottom, right to the edge, and the next goes the same way as long as the last could still get to her. So one side of the floor is always clear, even right in front of it, and once an arm's gone by she can step in behind it. In a stage where it's down for good, a sweep can't be deeper than about half the floor, or there's no room between it and its body.

**What a boss pays** is in its own file, under `pays`, and comes on top of what its place pays.

**One that isn't in the game yet** has `"hidden": true`. Only the test page wakes it. For everyone else it's a drawing on the wall, and the nests are the end of the place. To put it in the game, take that line out. Whoever has cleared the place already gets it when they go back.

The drawing is in the folder of the place's theme, under the boss's id. Its notes say where it's rooted, where its eyes are, where the floor starts in front of it, and how far it lights the dark. It has no arms of its own, only notes for them, `arm1` and on: where each leaves the body, which edge of the screen it goes off (`top`, `left` or `right`) and where along it, and how thick it is. `skin` is their outline, their color and the shine on them.

`src/drawing/bosses.ts` picks which drawing a boss has, and says what each can do. `src/drawing/boss.ts` is the usual one. It opens the eyes and draws the arms. Every blow is one of them, and two at once are two arms. A strike is one that goes off the top, and a sweep is one that goes off the side it comes from. With too few, one arm does more than one job. `src/drawing/fire.ts` draws the fire, from the same sum that decides what it burns. Its sparks come from anything in the room with a `sparks` note, a column and a row for each. The arms, the marks on the floor and the flames in `art/things/flame.txt` are approved.

To try one, add `?test`, open the map, choose **Stations**, and press the station's **Boss** button. It starts with the boots, five powers, whatever somebody would have bought by then, and the nests one hit from gone. One at home has a button of its own, starts with no powers, and going down puts you straight back in.

## Not settled


- **Losing things to a pickpocket** could annoy more than it amuses. It needs playing.
- **Which line gets what first.** The plan was for one kind to turn up sooner on each line: the eel on Blue, the door-holder on Orange, the straphanger on Green. For now they come at the same minutes on every line.
- **How hard they make it.** The feeder and the straphanger seldom hurt the bots, which always leave a landing spot in time. People may find both harder.
- The shells are drawn from what those things usually look like, not from photos of these ones.
