# Building places from shared parts

How we make stations, cars and rooms cheaper to build. The owner agreed to it on December 29, 2026. It comes before any more station fights.

Whoever's working on this keeps the [progress](#progress) table true, in the same pull request as the work.

## Why

A room is cheap: a file of 15 to 60 lines that says what stands where. What goes on in it isn't. Every new hazard has been its own system, with its own rules, drawing, sounds, warnings and tests. The first three station fights took about 50 lines of room files and 450 lines of new code, and nothing they did worked anywhere else.

| Written for | Where it is | What it can do |
| --- | --- | --- |
| Things in a room | `src/rules/surroundings.ts` | Water, panels, wires, whatever breaks, rolls, flashes or feeds growth |
| Parts | A file each in `src/rules/parts/` | Whatever a room does of its own accord. [The table below](#the-parts) says what each one's for. A Green Line try adds `curves`, on `claude/green-curve` |
| Wood Island | `hides` and `live`, in `content/things/` | Grass that growth sleeps in, and water with current in it for good |
| Bosses | `src/rules/boss.ts`, with `runaway.ts` for one that's a train she's riding on, and `powered.ts` for one that's fed by rides with switches | `strike`, `sweep`, `fire`, `surge`, `shorts`, `brakes`, `swerves`, `crowds`, `boards` |

Two other things slow us down. Everybody edits the same files: `src/play/game.svelte.ts` was in 30 of the last 60 changes, and three branches open at once all changed the same 11 files. And there's no way to look at a room, so everyone who builds one writes their own.

## What the player should notice

Nothing. The game plays the same after each step as before it. What the owner should notice is that a new station turns up sooner, and that they can open any room on their phone.

## The parts

The 30 station ideas for the Blue and Orange lines come down to these.

| Part | Such as | Stations that want it | So far |
| --- | --- | --- | --- |
| **Goes along a route,** and hits, scares or carries what it meets | A streetcar, a pack running laps, a shaft of light | Bowdoin, Government Center, Suffolk Downs, Wonderland, North Station, Orient Heights' yard | `circles`, `laps`, `loops`, `shines`, `grabs`, `calls`, `hauls` |
| **Goes away and comes back,** when she sends it | Nests on trucks | Maverick's old streetcar loop | `rolls` |
| **Says something** when she asks it to, once the fight's over | An old recording | Maverick's old streetcar loop | `recites` |
| **Moves what's on it** | A walkway, a tide, wind from a fan | Airport, Revere Beach, Back Bay, Stony Brook. The Green Line's curves, a ferry's deck | `carries`, `curves`, `blows`, `forks` |
| **Comes on a beat** | Doors, a passing train, crossing gates | Oak Grove, Sullivan Square, Roxbury Crossing. Every Orange car | `doors`, `passes`, `splits`, `commutes`, and `sends`, which she sets off herself |
| **Comes down the room,** and stops at any wall that stops shots | Barrels off a street that's dug up | North Station | `tumbles` |
| **Comes for her,** in a straight line, and hits whatever's in between | A road roller | Jackson Square | `charges` |
| **Goes loose in the room,** and stays wherever something stops it | A fridge, an office chair and a mattress. They go straight and gather speed, bounce, or slide and push | Every Red car | `trundles` |
| **Makes growth** out of what comes down to it, unless she takes a piece away | An assembly line | Assembly | `makes` |
| **Lets growth in** until she's seen to it | Doors at both ends of a room, a gap in a fence, pipes in the wall, an escalator | Orient Heights, Downtown Crossing, Aquarium's pump room, and packed cars from Airport to Wonderland | `locks`, `ends`, `pipes`, `escalates` |
| **Falls** where its shadow is | Shop signs off a truck, a pane of glass | Community College, Forest Hills | `drops`, `glazes`, and the boss's `strike` |
| **Floor that changes** | Planks that go, soft asphalt, water, fire | Aquarium, Beachmont, Revere Beach, Ruggles | `floods`, `dips`, `sinks`, puddles, `fire`, `shorts` |
| **Hides** what's in it | Long grass, the half with no lights, portraits, the dust from a mushroom | Wood Island, Tufts Medical Center, Green Street, Broadway | `hides`, `starves`, `blinks`, `sprouts` |
| **Throws things** at her whenever it can see her, and hits whatever's in between | Scrap on a dump | Wellington | `lobs` |
| **Draws growth** | A battery, a banquet, a whistle | Orient Heights, Malden Center, Chinatown | Bait, Orange's screens, `sits`, `queues`, `copies`, `steams`, `lays` |
| **Opens in the floor,** and something on the wall says which is next | Plates with a light bulb over each | Maverick | `opens` |
| **Rattles in the floor** before something looks out, and goes back down if something heavy lands on it | The steel covers over a pit | The repair shop at Wellington | `rattles` |
| **One half or the other,** and she can change which | Power from a third rail, or from a wire | Airport's switch room | `switches` |
| **Leaves nothing to stand on** but what's there | Cars of a big wheel, a broken bridge | Wonderland | `swings` |
| **Is somewhere else each time its doors open** | The elevator of a tower | Charles/MGH | `lifts` |
| **Goes round and round for good,** and can only be hurt from behind | Newspaper carts in one-way passages | Harvard | `rounds` |
| **Rings whoever goes by it,** once she's got it swinging, and they set off what they brush against | A row of pipes with hammers | Kendall/MIT | `rings` |
| **Runs when she starts it,** the way it points, and takes the feet of whatever's in between | Floor polishers, with a boss to knock over | The bargain basement under Downtown Crossing, which is only on the test page so far | `shops` |
| **Stops everything but her** until she starts it again | The clock that has to be wound | South Station | `winds` |
| **Reacts when it's hit** | Fish tanks, heaps, pushcarts, a piano | Aquarium, Orient Heights, Wellington, Haymarket, Massachusetts Avenue | Breaking, rolling, scattering, flashing, spilling, `bumps`, `shoves`, `plays` |

We thought Maverick didn't need a part, but its plates, the order they go in and the bulbs that show it all have to agree, so they're one. It's the same with Green Street's portraits: who's in which frame, what she aims at and the eyes on the move.

**Each part answers three questions,** and a room's file gives the answers:

1. **Where?** A box of floor, a route, a doorway, a spot, or wherever she is.
2. **When?** Always, on a beat, when something's hit, or when somebody steps on it. If it comes and goes, it says how long it warns.
3. **What does it do to whoever's there?** Push, hurt, throw, trip, soak, burn, hide, let in, take out or attract.

So a walkway is a box that always pushes. The tide is a box that pushes and soaks on a beat. A fan is the same with no water, and it blows shots about too. That's the aim, and not a rule: if two parts come out clumsier as one, leave them as two.

**Every part has to:**

- work in a car, on a platform, and in a room off one, on any line. A room lists its own in `does`, and so can a stretch of line in `places.json`. A room can have several. `ends` has a list of `loads`, and is only in cars that are that full.
- do the same to growth as it does to her, or say that it spares her. Open doors do, since she'd be left behind.
- say `waits` if it lets growth in, so Emergency stop holds that up too.
- say where it's about to be dangerous. The warning on screen, the bots and the check that there's always somewhere safe to stand all read that one answer.
- warn by how it looks, on a platform. The departure board covers what the train says there. A sound isn't enough, since it might be off.
- never trap her, and never stop a trip from ending.
- keep its place in a save.
- live in files of its own: one for its rules, one for its drawing, one for its tests. Adding a part touches one list and no other shared file. Its sounds and words are in the room's file, and what a sound's made of is in `content/sounds/`.

**There are two kinds.** One that comes and goes has a beat: `first`, `every` and `warns` say when. One that's always going has none, and it's still there once the lights are on, so it has to stop itself if it should.

**To add one,** copy `passes` if it comes and goes, or `carries` if it never stops. They're the shortest of each. Each has a file in `src/rules/parts/`, `src/drawing/parts/` and `tests/parts/`. Then put it in the list at the top of `src/rules/parts.ts`, which says what each file needs in it. `everywhere`, in its tests, puts it in every room there is and checks most of what's above. `soon` is the one answer about where it's dangerous and when. If there's somewhere she'd do well to stand, `helps` says where and until when, and a practiced bot goes there. If she'd do well to stay there while she fights, it says `about` too. If there's something she can do to it with a button, `offers` says where she can do it from, `pressed` does it, and `button` in the room's file is what the button says. `switches`, `escalates` and `starves` are the ones that have one. If she has something to press and it isn't plain to see what that does, give the part a `hint` in its `shape` and the room's file a line for it, and the game says it the first time she presses it. If it has a say in what she aims at, `aims` puts something first or leaves it out, and what makes the difference has to show on the floor. `ducks` says it's down behind something, so what she fires goes over it, as `splits` does. Growth stays in a room when she goes out of it and the part starts again, so one that keeps track of its own has to find it again. `makes` does. If going down the stairs and back up shouldn't make it ready again, `back` says how it is after so many seconds away. `plays` does, and a nest that was stunned when she left has whatever's left of that.

**To use one,** list it in a room's `does`:

```json
"does": [
	{ "do": "passes", "first": 5, "every": 13, "warns": 2.2, "says": "Please hold on. A train is passing.", "source": "https://…", "sounds": { "warns": "train-nears", "comes": "train-passes" } },
	{ "do": "carries", "box": [112, 78, 660, 110], "way": 1, "speed": 50, "trips": 1.2 }
]
```

Some of the cars' parts don't fit a row. With `poses`, some kinds of growth stand still while she faces them. `guesses` is a round of a game: a star moves from number to number, and she stands on the one she thinks it's at.

**`locks` can happen twice.** Its doors shut when the nests are gone. With a `rush` they're thrown open again once she takes the tool that's in the room, and the place's `pays` is for getting through that. Such a room needs a `tool` spot, and an `unbar` one at a door for anyone who went down first.

**`switches` splits a room in two.** `at` is where, and there's a switch on the wall there. The half that has the power shocks everything on its floor, and gives the nests there their health back. `halves` says where each one's power comes from: rubber boots are good against what comes up out of the floor, and not what comes down from above. It has to ring for long enough that she can walk out from the far end, and the checks say so if it doesn't.

**A car can have the line's parts its own way.** Its `changes` say what's different, by the part. This is what's said at the movies' doors:

```json
"changes": { "doors": { "says": "Please find your seats." } }
```

## The steps

Do them in this order. Each is a pull request of its own or a few small ones, and `main` can always be published.

### 1. One system for parts

Start once the Orange Line's hazards are in `main`. Move `doors` and `passes`, then `circles`, `carries` and `laps`, into the shape above. `routine.ts` and `arena.ts` have gone. The boss's attacks follow if that comes out simpler, and otherwise they stay.

*Done when:*

- The same start still plays out the same way. Before changing anything, record what happens in a few hundred shifts by the bots, on every kind of car, station and room. Compare it after every step. That's `npm run record`, and it compares what's drawn too.
- Any part works in any kind of room. A test puts each of them in all of them.
- **Back Bay's fans go in as a rough room using files alone.** They didn't quite. Its two rooms are only files, but the wind is a part of its own, `blows`.

### 2. A page for looking at rooms

This is the gallery [the plan](PLAN.md#built-to-grow) has always had. It has every room, car and place, at any hour, dark or lit, at each phone size, with any weapon and any growth. What you've chosen is in the page's address, so a link opens exactly that. It isn't linked from the game, and it never touches a save.

It comes with two commands: one saves a picture of a room, and the other has bots play it. They play three ways: ignoring what the place does, keeping out of its way, and using it. Using it should win.

The page is the test page with a room in its address, such as `/play/?test&room=car-beach`. The pictures come from `npm run look`. The bots wait for step 1, because they need the parts to say where it's dangerous.

*Done when:* the owner opens a link to a room on their phone, and a builder makes a room without writing a script of their own.

### 3. Smaller files

Wait until few branches are open, as this moves a lot of code. It changes nothing else.

- **`game.svelte.ts`** (2,011 lines) splits by job. Done: what the test page can do, real alerts, home and its shop, the trains at the platform, the switchboard, and getting what's still to come from the site each have a file. What's left (about 1,060) joins them up: the trip itself, hints, menus and the save.
- **`scene.ts`** (1,043 lines) asks each part to draw itself, and stops knowing what they are. Done. It's under 500 now: where the picture is, and what goes on top of what. Her, things, growth, water, the dark and the ways out of a room each have a file in `src/drawing/`, and share what's in `picture.ts`. The parts of a room drew themselves already. Now bosses do too: `bosses.ts` has everything the scene can ask of one, and a new one is a file of its own and a line in `bossFor`.
- **`src/content/fight.ts`**: each part checks its own room files. Done. What each kind of file has to look like, and what can be wrong with one, is in `src/content/checks/`: weapons and powers, growth and bosses, things, rooms, home, what she brings home, shifts and lines. `beyond.ts` has the tools, the barriers and what's off a station.
- **`tests/game.test.ts`** splits the same way. Done: `tests/game/` has a file for each job, and `pretend.ts` there is the clock, feed, screen and device they all run on. They go side by side now, so the checks are quicker.
- **A line can have its own plain platform:** a folder called `art/places/<line>-plain/`, with a layout for `platform` and one for `station`. Its stations in a tunnel use it until they've a folder of their own, and it comes with that line's drawings. Stations in the open still have the stand-ins, as no drawn platform shows the sky yet.
- **A line opens when home has a room for it.** Until then it's a folder nobody can see outside the test page, and its drawings are never downloaded.
- **A line that splits lists each way its trains go,** in `runs` in its `line.json`. To find what's next to a station, use `onward` and `ahead` in `src/rules/track.ts`, or `src/trains/ways.ts` where stations are counted by their place in the list. Never add one to that place: the next in the list can be on another branch.
- **A room for a station on two lines says which one it's for,** with `line`. Without it, it's that station's room on every line.
- **How each fight last went** is in `src/bots/fights/`, with a file for each station and each kind of ride, in place of one that nearly every station changed. `npm run fights -- save` only writes the ones that have changed, and only the ones it's asked about if it's given any.
- **A button on the test page is a line in `content/tries.json`,** so nobody edits a screen to add one. One with a `line` is a ride, and one with an `at` is a station: `dark`, lit with the `tool` still to pick up, or straight to its `boss`. It shows under *To try*. Take the line out once the thing is in the game.

*Done when:* two people can build two stations at once without changing the same file, apart from lists.

### 4. Cheaper drawings

*Suggested, and to be tried on one station first.* Drawings are most of what a place takes. The shed at Wood Island needed 7,500 lines of them. A place's walls are already made of panels, so let one place borrow another's and change only its colors and the few panels that make it that station. Five Blue Line stations have a fight outdoors and could share the ground, the fence and the sky.

*Done when:* the owner has seen a station made this way and says it doesn't look like the last one.

## How a station gets made after that

1. **One sentence and one fact.** Why is this happening here? It has to [make sense where it is](PLAN.md#what-youd-recognize-at-each-blue-line-station).
2. **A rough picture, for whoever's building it.** Look at it cold. A streetcar on a train platform would have ended here.
3. **A room file made of parts,** the bots' numbers, and its own drawings and sounds.
4. **Somebody else plays it.**
5. **In it goes,** with what it sends home and something to read that fits the place. The owner plays it with the rest of [its section](WORK.md).

## Progress

| Step | State |
| --- | --- |
| Orange Line hazards in `main` | Done |
| Fights for Government Center, Airport and Suffolk Downs | Done. The owner has played them and says they work, and they're in the game |
| Revere Beach | Done. The owner has played it and says it's good, and it's in the game. Its tide is a part, `floods`, that any room can have |
| Maverick | Done, and in the game. It's on the platform itself. Its bulbs and plates are a part, `opens`, that any room can have |
| Haymarket | Done, and waiting for the owner to play it. Its pushcarts are a part, `shoves`, that any room can have |
| North Station | Done, and waiting for the owner to play it. The coach is a part, `hauls`: two of any kind of growth pull one of the room's own things along, and its wall goes with it. The barrels are another, `tumbles`, and any wall that stops shots stops those, in any room |
| Community College | Done, and waiting for the owner to play it. What falls is a part, `drops`: anything flat with holes in it, as big as a room can hold |
| Sullivan Square | Done, and waiting for the owner to play it. The train and its button are a part, `sends`: a track along the top of any room that growth goes to feed at, and something she stands on to clear it |
| Assembly | Done, and waiting for the owner to play it. The line is a part, `makes`: any three pieces, what they make together, and what they make with one of them missing. A part can say what she aims at now (`aims`), and this one goes by a line on the floor. Growth can have `rubber`, which is the share of a shock it feels |
| Wellington | Done, and waiting for the owner to play it. The scrap is a part, `lobs`: one kind of growth, in any room, throws things at her when nothing solid's in between. What takes them is whatever the room has that stops shots, and anything of that with health wears out. If the room says so, another one's tipped when there are few left. Whatever stops one makes it drop what it's holding up. Its repair shop is built too, with the track hammer on the wall. The pit's covers are a part, `rattles`: the room's nests live under them, and only come up now and then. Its door takes the crew key and the pry bar |
| Malden Center | Built, and waiting for its review. The table is a part, `lays`: anything long a dash goes over, with things plugged in along it. Growth on the other side from her stops at whatever's on. When that's nearly out it blows across her side, and so does everything that's on in a row with it. What was feeding there is stuck to it for a moment, and over the table's the way out. The kitchen puts some of them on again |
| Downtown Crossing | Done, and waiting for the owner to play it. The escalator is a part, `escalates`: one of the room's own things that growth comes down in lots, until she jams it |
| Chinatown | Done, and waiting for the owner to play it. The locomotive is a part, `steams`: any boxes of floor round any of a room's own things. Steam gets up while she's in them, and then there's a whistle that growth can't leave alone |
| Tufts Medical Center | Done, and waiting for the owner to play it. The half with no lights is a part, `starves`: a stretch of any room's floor where growth is weak and slow, and only its eyes show. She can pull the plug on the rest of the lights, until something walks over and plugs them back in |
| Broadway | Built, and waiting for its review. The mushrooms are a part, `sprouts`: whatever's finished off in any room comes up as one, and when she bumps it, what comes out hides her from everybody and everybody from her, past as far as her lamp goes. What can't see her stays where it was, spits at nothing, and a hit out of there counts for more. `misses` is new, and any part can use it: a growth that can't see her doesn't spit at her. The smoke mask will get her through the same dust |
| Back Bay | Done, and waiting for the owner to play it. The wind is a part, `blows`: any fans on the back wall of any room. It takes growth, bait and cells to the front edge, and a hit counts twice with it behind her. It stays apart from `carries`. A belt is a box of floor that carries her as well and never stops, and wind is the whole room, comes and goes, lets her stand still and moves what's in the air. The two share one line, the one that adds to where something is |
| Massachusetts Avenue | Done, and waiting for the owner to play it. The piano is a part, `plays`: any of a room's own things that she can play a note on. It throws growth back, and into a nest if there's one behind it, which jams the nest for a few seconds. A note over somebody's head says that's where they'd go, and a big one over the piano says it's ready. Once the station's lit she can play it whenever she likes. We'd meant to give `bumps` a reach. That one goes off when it's touched, throws her too, keeps score and tilts, and none of that's any use to a piano |
| Ruggles | Built, and waiting for its review. The asphalt is a part, `sinks`: a floor she can soften, all but any boxes of it that stay firm. Growth sinks in and nests go in up to their doors, so nothing comes out of them for a while, and her boots go in if she stands there too long. It stays apart from `dips`. That's planks that go from under whoever's on them and kill them, and she sets it off by dashing off the end. We tried patches that were always soft first. The bots did better by ignoring those |
| Roxbury Crossing | Built, and waiting for its review. The gates are a part, `splits`: arms that come down along any room on a beat, and leave a way round. A few of whatever gets there waits across from her, and the arms toss it back when they go up, onto a nest if there's one behind it. She'd shoot them before they were tossed, so what she fires goes over whatever's down behind an arm (`ducks`). The rest goes round. More can come running in when the bell goes. We'd meant them only to cut the crowd in two. The bots did no better with that than by ignoring it, wherever we put the gap |
| Jackson Square | Built, and waiting for its review. The road roller is a part, `charges`: something big that hunts her around any room. It turns to face her, or her bait, makes up its mind, and goes that way in a straight line. Going square over a nest does it a lot of harm and leaves it flat for a few seconds. Only catching the side of one knocks it shut for a moment and does no harm, or the roller would do her fighting for her. She can't hurt it, aim at it or walk through it, and it picks up where it stopped if she leaves. If it's stopped against her or over a nest, it backs off about its own length first. It used to stay there, and from the edge of the floor she couldn't walk out of the next one in time. It stays apart from `shoves`, which she sets off herself, and from what growth that lunges does, which can be stopped. We tried rollers that were nests themselves first, for her to crash into barriers. The bots won every time, whether or not they used that. A part can say how `flat` a nest is drawn |
| Stony Brook | Built, and waiting for its review. The brook is a part, `forks`: water that runs down one of two beds in any room, and a board she kicks to send it down the other. It takes the growth in its way out at the end, and it never does anything to her. It stays apart from `floods`, which comes and goes by itself. A nest under it is shut, and holds back what it would have let out until the water's gone. The one farther down the bed waits for the nearer. A part can say it has a nest shut (`closes`), so the gun, the other growth and the padlock all leave it alone. Growth comes up the dry bed faster than it walks, and that's where the danger is. The board has to be in the middle of the room. At one end, fights ran to four minutes. It has no hint: the button at the board says enough |
| Forest Hills | Done, and in the game. The roof is a part, `glazes`: panes over any room that she can shoot out from the light under them, and that come down on whatever's in it. She only ever aims at the one she's standing under. It can shake the lot loose too, and then there's a shadow, and boards on the wall to hold up. A board stops whatever comes down on her, glass or an arm out of the roof, and nothing that comes along the floor. It warns for long enough to get one from anywhere on the floor. A boss with `roosts` lives up there, and only its own glass brings it down. It stays where it woke until that's happened once, so put its `lair` under the light she's standing in. If the way out's nailed up, she can always pry it open. How she holds a board up is all in `controls.ts` |
| Green Street | Built, and waiting for its review. The portraits are a part, `blinks`: frames along the back wall of any room, with its nests in some of them and a harmless kind of growth in the rest. Real ones blink. Every so often a real one and a plain one swap, and later two pairs at once, which never cross. She aims at the one she's under and no other, and its lamp comes on. Under an empty frame it's the one next to it, because she stood there with nothing to do. Growth within 32 of her still goes first, because without that she got pinned. Both kinds take a hit the same way until she's been hitting one for a second and a half. Then a plain one drops crooked till the next swap, and a real one shows it's hurt. At first she aimed at whatever was nearest and skipped the plain ones by herself, and then there was nothing to work out. A part can say what jumping shots pass by (`lone`), and draw growth with no health bar (`bare`). |
| Oak Grove | Built, and waiting for its review. Its trains are a part, `commutes`: they end at any platform with a track on each side, stop at one end of it or the other, and open whatever nests are there. Each train can bring more than the last, and kinds the first one didn't. An open nest spits sooner, and so does one that's had a suitcase. One she's padlocked takes no suitcase and lets nothing out. Nobody but whoever's carrying something gets off while there are `most` about. The others who are waiting are in `src/rules/waiting.ts`, for the Reading Express to use as well. A room's nests can be `still`, so nothing comes out of them there. A part can draw a nest with its door `shut`, and a hit that counts for less now looks it |
| Maverick's loop | Built, and waiting for somebody who's never seen it to play it. The trucks are a part, `rolls`: rails that go round behind the back wall of any room, with a nest on each truck. The nests have their doors shut, and whatever hits one bounces off. One at a time one of them strains at its door and rocks its truck, and in four and a half seconds it lets growth out. If she shoves it off while it's doing that, it goes out one arch and comes in at another with its door open, and the posts of that arch fill up as it gets near. That's the only time anything hurts it, most of all at first, and it staggers whatever's standing by the arch. A truck she shoves at any other time only goes for a ride, and then it's eight seconds before another one strains. The button is always for the one that's straining if that's in reach, and from a little further off. It's only an outline for any other. A dash or a hit that carries her off leaves the button there for a moment, because a press used to be lost that way. A shove up to a third of a second after it's let growth out still counts, because her thumb was on its way. Touching a cabinet doesn't hurt (`tame`), because she has to stand against one to shove it. She aims at the open one before anything else. At first any of them came back open, and shoving at random won as often as being there. Having to pick the one that's straining put that right, and one that's only knocked along by the one she shoved comes in shut, or the pressure washer still won a third of the time that way. Shut nests used to be hurt a little, and open ones only from close by, and somebody playing it without being told took both for a broken gun. A shut one takes nothing now (`softens` can say 0, and then she aims at anything else first), and an open one's as soft from anywhere. Nobody tells her any of it. It's twice as fast behind the wall as in front, so she's about there when it is, and if there's nobody left to fight, one's shaken off it on the way. The timetable stays off in there until the nests are gone (`unlisted`, which any room can say). Then there's an old recording in the box on the wall. That's a part as well, `recites`: once there's nothing left to fight she can play it from beside `at`, as often as she likes, and it has the sign to itself for as long as it `lasts`. What it `says` is the owner's, and it needs a `source`. The stairs down from the platform are boarded over by a barrier (`by`), and they stay open once they've been opened |
| Charles/MGH | Built, and waiting for its review. The elevator is a part, `lifts`: any room with doorways in its back wall, and a list of floors. A nest lives out on each floor and nothing reaches it until that door's open. What's waiting there is squashed in front of it, and until it gets on, whatever hits one of them from straight in front goes through them all. A nest that's still there on the way back gets on too, and shakes first, and so does the last one left. Once every nest that's left is aboard it only goes from one end to the other, and only `few` more get on, so she can see the end from there. It finishes at the top. What's on each floor, the doors and the shaft are one drawing that the room names. A `helps` can say `charged`, for somewhere she'd do well to turn up with a full charge, and the bots go by it |
| Kendall/MIT | Built, and waiting for its review. The pipes are a part, `rings`: any room with a track along the top, and levers on the floor. A push as the lever gets to her end swings the hammers further, and one at any other time takes some of it away, so pushing it over and over never gets them going. Growth comes straight over the track from wherever she is. Once the hammers are hitting the pipes, whatever comes by one hums, which wears it out and can't hurt her. One that hums and brushes against a nest sets that humming too. A nest's door is shut until then, and a hit does half and only lights up the door. It flies open when it's set humming, and while it hums a hit counts twice, and looks it. Once the station's lit the levers still work, and the pipes ring for her, half of them each way. The hammers settle when a train comes in, and the levers don't. Its button says when it's `quiet`, which makes it only an outline, and `high` puts the departure board away while she's at a lever |
| Harvard | Built, and waiting for its review. The passages are a part, `rounds`: a loop round any room that everything goes one way about, as four numbers, with the room's nests on carts that never stop. Each cart goes faster for every one that's gone. From in front most of a hit glances off, with a spark and no flash, and from behind it all goes in. Which side of a cart is which is where she is round the loop, not the way it's facing, so it holds at a corner too. She goes for a back in reach before a front. A nest doesn't spit at whoever's behind it. The rest of them go round faster than the carts, and only turn to go for her when she's ahead of them and near, so behind the last cart is where they come up on her. Nothing carries her along, and she walks up the hill as fast as down it. With the carts standing still, the bots lost more by going round behind them than by ignoring them, and with a hit from in front doing as much as any other, it made no difference. A part's drawing can say how a nest stands now (`stance`): which drawing it wears, which side of it shows, and if it's facing away, when its eyes don't glow. The one drawing has all three sides, with `side-` and `back-` in front of a pose's name. A room's picture can be `still`, in its `kit.json`, and then it never goes along with her. That's for a room that fits on the smallest screen with the buttons showing, which is 300 wide |
| Bowdoin | Done, and in the game. The light from its window is a part, `shines`, that any room can have |
| Beachmont | Done, and in the game. The pier's loose planks are a part, `dips`, that any room can have. What it leaves is a thing with `over`, which stops anybody walking and lets a dash across |
| Wonderland | The midway's done, and in the game. Its carousel is a part, `grabs`, that any room can have. Last Stop and the way down are built, and waiting for the owner to play them. The way down is a part, `swings`, that takes a tool. The boss isn't a part: it's `powered` in its own file, which any boss can be |
| Aquarium | Its fish tanks are things any room can list: `fish-tank` stands on the floor and `wall-tank` is in the wall. What they're made of is in their files. `glass` breaks after so many hits however hard they are, `spill` leaves water that can go live once, and `gushes` pours it down the room. `stays` keeps it broken. The pipes in the pump room are a part, `pipes`, that starts when a weapon's taken from a cabinet (`swap`) |
| South Station | Built, and waiting for its review. The clock is a part, `winds`: any of a room's own things that the rest of the room keeps time by. Just wound it races, it slows all the way down, and then everything stops but her. What she fires hangs where it is, and a hit that needs no shot waits on whoever it's for, until she winds it. Nothing of hers fills up again while it's stopped. All of it stays there however long she takes, but she only has a few seconds of hitting things before she has to wind it. Anybody who's been hit is outlined, and what it'll take out of them is white on their bar. `paces` says how many moments go by in the room for one of hers, `stills` says it's stopped, and `keeps` holds on to a hit, and any part can use those |
| Shuttle bus | Done. Its doors are the `doors` part, with a few settings that only a bus has |
| 1. One system for parts | Being built. `doors`, `passes` and the three station fights have moved, and the recording is the same. The Orange Line's cars are the first built from parts from the start. Back Bay's fans and Massachusetts Avenue's piano are built |
| 2. A page for looking at rooms | The page and the pictures are done. The bots keep out of the way of a part, and they can use one or ignore it if it says where she'd do well to stand. `opens`, `shines`, `shoves`, `dips`, `drops`, `grabs`, `hauls`, `sends`, `makes`, `escalates`, `starves`, `steams`, `blows`, `lobs`, `lays`, `plays`, `sinks`, `splits`, `charges`, `commutes`, `forks`, `blinks`, `glazes`, `copies` and `guesses` do so far. A part can also say what it `seems` to somebody who hasn't worked it out, and a bot that ignores the room goes by that |
| 3. Smaller files | Done. `game.svelte.ts`, its tests, the checks on the content and `scene.ts` are split |
| 4. Cheaper drawings | Not started |
| The other stations | Waiting for steps 1 and 2 |
