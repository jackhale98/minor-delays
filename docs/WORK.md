# Work under way

What's being built, by whom, in what order, and how. [PLAN.md](PLAN.md) says what the game is, and [DECISIONS.md](DECISIONS.md) what's been decided. If you're picking this up with no memory of it, read those two, then start here.

Whoever is running the work keeps this page true. Builders don't edit it. They report, and the page changes when their work goes in.

## How a section gets made

The owner's call, December 29, 2026: build a whole section, get it into a good state, and then they play it and ask for changes. Before that they were asked about every picture and every rough version, and that was most of the wait.

1. **One builder has a section,** such as the rest of the Blue Line's fights, and one branch at a time. The plan already says what each stop is. They choose the details themselves.
2. **They build it from [shared parts](PARTS.md),** drawings and sounds included, station by station. Each station goes into `main` when it's finished, so branches stay short. A line that isn't open yet stays shut until its section's done.
3. **They play it by touch** at 852 x 393 and 568 x 260, look at their own pictures, and run the bots. Stand where the room's trick is used and check that no nest is under the buttons. Do that before drawing it. Anything that changes a fight, a weapon, a power or what's for sale also gets [`npm run fights`](#balance).
4. **Somebody else plays it,** then reads the code. New art gets looked at by someone who didn't draw it. They block only on what a player would notice, a stuck trip or a lost save. The builder fixes what they find.
5. **The owner plays the finished section,** with a short list of what's new and how to get to each piece. What they want changed gets done first.

**Stop and ask the owner when:**

- it changes how fighting, dying, money, tools or saves work everywhere
- it goes against something in the decision log, or the plan's own words
- it costs money, touches their accounts, or can't be undone
- the game could come too close to a real accident or a real person
- the idea in the plan turns out not to be fun, and the fix is a different idea

Everything else, decide, and say what you decided in the pull request.

**Keep it quick:**

- Three builders at most on one machine. It has four cores, and past that every test run gets slower for everybody.
- Run the tests for what you touched. GitHub runs all of them on every push.
- Don't edit `src/play/game.svelte.ts` for a station. If a station seems to need it, the shared part is what's missing.
- Look for a part that already does it before writing a new one, and for a wall, floor or thing that can be drawn again in other colors.

**Who does what.** The owner's call, December 31, 2026: not everything needs the strongest model at its highest effort. New fights, bosses and blind reviews get the strongest one at high effort. Small fixes, docs, live checks, and anything that repeats a pattern that's already settled go to a cheaper one at medium. If work comes back worse, move it up again. A builder has one or two stations and then hands over, with a list of what they had to find out for themselves. What's worth keeping goes on this page.

## What a new room has to pass

Most of these are here because a room got it wrong.

**Before drawing anything**

- Choose where the nests go by where she stands to use the room's trick. Then check at 568 x 260 that none is under a button or off the screen.
- Get it playing with rough shapes. If using the trick doesn't win more than ignoring it, change the idea, and don't add rules to rescue it.
- Send an outline and a rough picture to whoever's running the work.

**The fight**

- Its danger comes from the place, not from more health on the nests. It takes 40 to 80 seconds.
- With the powers somebody would have by then, a middling bot that uses the trick wins 65 to 85% of the time out at the end of a line, and loses 3 to 5 cells. A practiced one wins 85% or more. Nearer home it's easier.
- She can stand still for three seconds when she arrives and not be hurt.
- Nothing hurts her that she couldn't see coming, on the small screen too. Nothing traps her, drags her or holds her for long.
- Something that stops growth, such as the padlock, a shock or a knock, stops whatever it was in the middle of.
- If she has to wait for something, she can see from across the room when it's ready.
- One hint at most, in one short sentence. It doesn't cover her or the thing it's about.
- A hint is only for something she can't see, like Back Bay's wind doubling her shots. A button that shows up where something can be done says enough.
- It doesn't play like a stop near it on the same line.
- The hint shows wherever she's standing, from the spot she starts at. Try it from the bottom of the floor, and by standing still.
- What she uses is near the middle of the room, or near where she starts.

**How it looks and sounds**

- Look at it at night. Something that's ready to use is brighter than something that isn't. `bright 1` in a drawing keeps it lit in the dark.
- She's never drawn standing on something big, or inside it.
- Where the floor stops, something drawn stops her: a wall, a fence, a heap, crates. It can't be told from the files, so stand her against each end and look, by day and at night, on a wide phone, whose notch side shows past the left end. A kit's `ends` says which drawing in `ends.txt` goes there.
- A sound that keeps coming back is about as loud as the rivet gun, or quieter.
- What it sends home doesn't stand on chalk that's for something else.

**Going in and out**

- Try the stairs in the middle of it. What the room was doing carries on, and nothing starts over in her favor.

## Something to read at a station

It's there from the start, and she can read it once the lights are on. Nothing points at it. Every station on the Blue and Orange Lines has one. A station that still has a `plaque` hasn't been done.

1. Pick what suits the place, of another kind than the stops on either side. On a wall, `notice-board`, or `notice-board-worn` outdoors, and on a column, `notice-board-small`. Against a wall, `journal-desk`, `journal-crate` or `journal-drum`. On the floor, `loose-sheet`, `loose-sheet-trodden` or `loose-sheet-held`. It mustn't glint, and the guidebook does.
2. Name it in the line's `places.json`, under `but`: `"place-astao": { "page": "notice-board" }`.
3. In the room's file, move the `"role": "page"` spot, and the `read` in `uses` to about 12 in front of it, with a `reach` of 26. On a wall or against one, `y` is the room's `top`. On a column, it's the column's own spot, with 0.5 more on `y`. A sheet goes on any bit of floor with no nest near it. On a loose floor, such as Beachmont's pier, the `read` spot can't be on it. Where water comes in, it goes on the dry side.
4. A platform with a fight of its own has two files, dark and lit, and the spot goes in both. One without shares `station.json` and `lit-platform.json`, which have a spot already, so give it a sheet.
5. If the place's `kit.json` says what a `plaque` `looks` like, take that out.
6. Look at it dark and lit (outdoors it's the hour that makes it dark, so add `&hour=night`), read it at 568 x 260, and run `npx vitest run --dir tests reading`.

**One of the room's own things can be what she reads,** such as a road sign. In the room's file, give it `"role": "page"` where it had its `thing`, unless a part looks for it by name. Name it in `places.json`, and put a `reads` note in its drawing that says which page in `art/pages/` it is up close.

## Something to find at a station

What she takes home is part of the room from the start, dark or lit, and nothing points at it. She has to spot it. Every station on the Blue and Orange Lines that has something does it this way.

1. Choose where somebody would have left it, or where it belongs, among things like it: the bear is on the top shelf of the prize stall, between two other prizes. It can be a bit bigger than they are, not twice as big. Keep it at least 30 from any nest, off the way to the stairs and the trains, and out of the bottom right corner.
2. Redraw `art/things/found-….txt` with no sign, crate, `light` or `bright`, and looking like the one at home (`art/things/<name>.txt`, though one that hangs on a column or stands open can't be copied as it is). If the room's `looks` names a drawing for it, take that out. Up off the floor it needs a negative `foot` and `rise 0`. In `content/things`, leave only its `size`, so it isn't in anybody's way in the fight.
3. If it needs something to sit on, draw that as a thing of its own, or as part of the wall. It stays when the find's gone, so it has to look right empty. The kettle's shelf is `tea-shelf`, in `stands` in `art/places/loop/kit.json`.
4. In the room's file, add `{ "role": "keep", "x": 487, "y": 79 }` to `things`. Its `y` is what decides who's drawn in front. A platform with a dark file and a lit one needs it in both, at the same spot.
5. Move the `take` in `uses` to where she'd stand, about 12 in front, with a `reach` of 18. On a loose floor the `take` spot can't be on it. Where water comes in, it goes on the dry side.
6. Look at it dark and lit (outdoors with `&hour=night`) at 852 x 393 and 568 x 260. Could somebody who's never seen it say what it is? Take it, and look at what's left. Then run `npx vitest run --dir tests finding keeps drawing nests content.test grows floods parts/`.

### A tool

It's done the same way, except that it keeps its orange crew case, because orange says it's a tool. The lamp on the case goes. The hook and line at Wonderland has been done.

1. Look it up below. One that a boss has, or that starts a fight when she takes it, stays in plain view with its lamp on.
2. Choose where a crew would have left it: against a wall, in a corner, by something they'd been mending. The case is 26 wide and stops feet and shots, so keep it out of the way in a fight.
3. In the room's file, add `{ "role": "tool", "x": 156, "y": 105 }` to `things`. That's what puts the lamp out and has it there in the dark. A platform with a dark file and a lit one needs it in both.
4. Move the `tool` in `uses` to about 12 in front, with a `reach` of 18.
5. Leave the drawing in `art/things` alone, with no `light`, `bright` or `glint`. The case is drawn round it, and the empty one stays when she's taken it.
6. Look at it and take it, the same as in step 6 above.

| Tool or weapon | Where | |
|---|---|---|
| Hook and line | Wonderland, in the car at the top of the wheel | Tucked in, in the corner by the rail. She can't leave without it, so it's never far off |
| Crew key | Orient Heights | In view. Schedule Adjustment has it |
| Pry bar | Forest Hills | In view. Fall Schedule has it |
| Rubber boots | Wood Island | In view. Taking them starts a fight |
| Pressure washer | Aquarium | In view, in its cabinet. Taking it starts a fight |
| Track hammer | Wellington | In view, in its cabinet. Taking it starts a fight |
| Rivet gun, third-rail coil | | She starts with one and buys the other |
| Jumper cables | Nowhere yet | Go by the rule in step 1 |

## Things that have caught builders out

**The room's files**

- `nests.from` needs a number for every nest. With three numbers and four nests, the fourth never turns up.
- A place's `kit.json` goes by the room's id, not the station's.
- Things on the wall need a negative `foot`. Solid ones stay their own size plus 26 from the ends of the room.
- A box that stops shots is at least 16 deep. A long thing's shadow comes from its `size`, so make that half its width, less 2.
- Draw about 40 more rows of floor, for tablets. Look at the right end with the lights on, because that's where a pattern gets cut off.
- Start her about 40 to the side of the stairs. Solid things stay 8 clear of the front edge.
- Stairs down out of a room are a hole with a rail: `stairs-down` at 42, `y`, with `box` `[0, y - 38, 80, y + 14]`, and the right end open. `up` is at 90, `y - 8`, with a `reach` of 20, and she starts clear of it, at about 114. Stairs that are wide and straight up the back wall have an `across` too, which is how far each way along them it works. A kit's `looks` draws it in another material. Check nothing the room moves runs into it, and run its fight.
- A platform's way down is the `door` in its `content/beyond` file, with a `box` so nobody gets behind or into it. Stairs up have `[485, 60, 568, 117]` on a platform 560 wide, and a `sign` on its pole, which is a thing of its own so she passes in front of it. Stairs that go down have `[488, 60, 568, 127]`. A thing with `"stairs": true` is walked into on a platform, keeps its button all across its open end in a room, and needs a `grown` frame for the dark.
- Something big that moves keeps off the spots in `uses`, where finds turn up.
- A part that keeps growth's ids needs a `back`, because growth gets new ones when she comes back in.
- A part's drawing is made again when the lights come on. What has to carry on past a win goes in the part's own state.
- No file in `src/rules` can have a content name in it, even inside another word.
- A part with `first`, `every` and `warns` all together is taken for a `Beat`.
- A class name in `Hud.svelte` is shared by everything on the screen. Tie a new rule to its own element, like `.hint.raised`.

**The rooms at home**

- A room with `"open": true` has no gate, and one of its `leads` goes back to the room it's off. The trains and the board carry on while she's in it. A side room for another line is a file like `content/rooms/break-room.json`, with its walls in `art/places`, and needs no code.
- For stairs, a lead says which `way` she's walking when she takes them, and `at` says where they come out. `x` has to be an edge of a box in the other room. A drawing with a `climbs` note is one she's drawn on.
- She takes stairs from anywhere she'd be walking at them, down to about where she starts on the platform. Past that, along the front, is the tunnel, so keep `sides` in that strip. They don't take her again until she's let go of the stick or walked clear.
- When buses replace trains, a home's `bus` spot says where the stairs up to them are. If those are the stairs to a side room, give it `"shares": "<the room>"` and give the room a `name`. She's asked which as she walks onto them, and there's no button.
- `up`, `until` and `has` work on things, on the walls and on lights, in any room at home. `until` can be something she finds, so a stand-in goes when the real one arrives.
- A home and the `platform` share one size and the same walls. Change both. So does what it was `before`, unless that has a `part`.
- `builds` work in any room at home. `after` counts only what's up in that room. Something in a corner needs a spot for before it's built (`until` the piece) and one for after (`up`), or what she's found disappears. `tests/furnish.test.ts` goes through every room for that.
- A piece that's new in a room she's already brought things back to is up already in her save. `knew` in the save is how it can tell.
- `part` is for a fight on part of a longer room. It's how far along the room the fight's left end is. `by` is the way in and out, if there is one. The fight keeps its own size and spots, and the rest is painted but shut off by whatever `shuts` names in the room's layout. Once the lights come on it burns back.
- Don't write a spot at State into the code or a test. Take it from the room's file.

**The fight**

- She shoots whatever's nearest. Anything she's meant to save for a trick needs `aims` or `ducks`.
- Holding growth still is free kills. A room that only does that is too easy, however it's tuned.
- A dash clears about 36 up or down. To get over something she has to be close to it.
- More growth isn't always harder, because what it drops heals her. Something faster, or coming from a worse side, does more.
- If she skips the wrong targets by herself, there's nothing left to work out. Let where she stands choose.
- Growth she can't reach yet can all turn up at once. Count the most that's ever about.
- In a tall room she's about five rows from the bottom of a small phone's screen. Look at anything drawn there.
- Bots with no delay win far more than people do. Try them a quarter of a second late as well, and with no powers.
- `seems` is what a bot that ignores the room goes by. Give it only what somebody who hasn't worked it out would see. `about` in `helps` makes one stand there whatever walks up to it.
- Measure it four ways: ignoring the trick, using it, using it a quarter of a second late, and practiced. If only the ones that know the answer do well, add one that knows it and doesn't bother.
- Bots and thumbs disagree. Rings on the floor hardly trouble a bot and beat a person, and arms that sweep across are the other way round. Settle a number with the bots and by touch.
- A mark on the floor shows what happens if she does the usual thing, which is stop. The hammer's first mark only showed a dash, so people stopped short and thought it hadn't come down.
- Whatever opens or turns up in the bottom right corner is under the buttons on a phone.
- Something she takes that starts a fight goes in `src/rules/loan.ts`, so that it's hers once she's won it.
- After making something fairer, measure it again. Two fair fixes at Forest Hills took the rivet gun from 68% to 93%.

**A boss**

- Its attacks go on after its turn's over. Count them across turns, and never leave her more than two arms to dodge at once.
- The safe side of the floor is safe right to the edge. Its own body can block a way out that looks open.
- If it looks hit, it has to be hit. Try every moment of its turn, and the last frame of it above all.
- What makes a sweep hard is how much floor it covers. Its speed and its warning did almost nothing.
- Make the first big moment happen right where she's standing, so nobody has to be told.
- The last part should be the hardest and the easiest to read.
- Let the room show how far along it is, like the leaves at Forest Hills.
- Hints, the timetable and the big buttons can cover what they're about. Look while it's asleep too, on the small phone.
- Somebody plays it blind twice: once before it's fixed, and once after.

**Tests**

- After adding a kind of growth, run `tests/boss.test.ts` and `tests/monsters.test.ts`. They check for frames that `tests/content.test.ts` doesn't.
- `put` in `tests/rules.ts` makes growth that's stunned for good. Pass `stun: 0` if it should walk.
- `npm run fights -- save` can drop a station's line, because it plays three of those that share a platform and a new fight changes which. It says which files are gone. Look at those before pushing.
- A new station moves the seeds of the recorded fights after it in the alphabet. Leave it out of the list to see whether anything else has changed.
- Saving a file in `src` or `content` reloads any browser that's playing it, and spoils the run.
- `/play/?test` gives her nothing. Add `power=usual` for what somebody would have by there.

## Balance

`npm run fights` plays every fight on its own, with every weapon, a middling bot and a practiced one. They go in with full health and what somebody would have by then. It says how often they win, how many cells it costs and how long it takes, then two lists: what stands out, and what's changed since it was last saved in `src/bots/fights/`, where each station and each kind of ride has a file.

Before a room goes in, play it with every damage in the rivet gun patched to 0. If a bot that only keeps itself safe wins more than now and then, the room's doing her fighting for her. Some powers do damage by themselves, so take those out too. Don't even the weapons out against a room or a boss.

Going out and coming back several times leaves the same growth as staying. `tests/coming-back.test.ts` tries it in every dark room off a platform that has a part, a new one included.

- **The mark is Kendall/MIT.** The owner played it, found it pretty difficult if you don't realize the trick, and said that's good. With the rivet gun, the bot that ignores the chimes wins 85% and loses 6 cells, and the one that uses them wins 100% and loses 1.5. Bots are kinder than people.
- Run it before and after. If something moved that you didn't mean to move, fix that or say why in the pull request.
- `npm run fights -- save` once the new numbers are the ones we want, and put the files in the same pull request. It only writes the ones that are new or that it says have changed. For one station it's `npm run fights -- save fights=place-aport`, and that writes its file whatever's changed. If `main` has a newer one of the same file, take that and save again.
- `npm run fights -- powers` says what each power does by itself. One that's far ahead of the rest is the only one worth taking, and one that does nothing for either weapon isn't worth a card.
- `'patch={"enemies":{"crawler":{"health":9}}}'` tries a number without changing a file.
- `npm run far` and `npm run career` are for whole trips and a whole playthrough, against [the plan's targets](PLAN.md#how-hard-it-gets). They take longer. Run them at the end of a section.
- Whoever plays a room by touch for a report plays it with the usual cells, and says how many if not.
- A ride in one of the special cars is three in a row of the same one, so it's harder than anybody's real trip. The coil loses most of its cells in the spotless car and the garden to puddles it's electrified itself. That's what the rubber boots are for.
- Bots find what's far too strong or too weak. They don't know what's fun, and they miss tricks people find. The owner's own playing counts for more.

## The sections, in order

| | Section | What's in it | State |
| --- | --- | --- | --- |
| 1 | **The rest of the Blue Line** | Fights at Revere Beach, Orient Heights, Maverick, Bowdoin, Beachmont and Wonderland. The second and third bosses, in the yard at Orient Heights and at the fairground. The crew key, and the hook and line. The switch room at Airport. The pressure washer. Growth on the platform at every station with a room | Built. Next the owner plays it and says what to change |
| 2 | **Orange, from home to Oak Grove** | The boss at the platform, the gate, eight cars of its own, the stations from Haymarket out, their finds, the Reading Express, the jumper cables, the track hammer, and what the line adds to buy | Built, all but the Reading Express |
| 3 | **Orange, from home to Forest Hills** | The other 11 stations, the pry bar, and the rooms at home they fill | Built. Next the owner plays it and says what to change |
| 4 | **Red** | [The list](PLAN.md#what-youd-recognize-at-each-red-line-station), Main street at home, and both ends of the line. Then Mattapan | Being built, and shut until it's done. All its platforms, cars and growth are in |
| 5 | **Saves on every device** | Passkeys from Stand Clear, one save per trip. The purse has to keep what was earned and what was spent first | Not started |
| 6 | **Green** | A generator for streets and stops, and the few made by hand | Two streets and the curves are drawn |
| 7 | **Ferries, then Commuter Rail** | Every dock and every last stop has an idea in the plan | Not started |

Tidying that makes the next section quicker comes between sections, when few branches are open: [steps 2 to 4 of the shared parts](PARTS.md#the-steps), and splitting `game.svelte.ts`. Each line's drawings load when she's heading there, so another line adds next to nothing to the start.

## Now

| Branch | What it is | Left to do |
| --- | --- | --- |
| `claude/push-wheel` | At Schedule Adjustment you push the drum into it, and it shoves the drum back at you | The owner's trying it. It wants somebody to play it blind before it goes in |
| `claude/reading-express` | The boss at Oak Grove, in rough shapes. It has the jumper cables, so the flood door at Aquarium and the Red Line both wait for it | The middle stage has its own idea now: the train stops, and the passengers line up at the door that'll really open. The owner has the link. If they like it, it gets drawn, and then the cables are wired up |
| The Red Line, in `main` and shut | How hard it is, both branches, its cars, what its growth wears, its platforms, and the rooms at South Station, Charles/MGH, Broadway and Kendall/MIT | Distances count from the nearest platform of home she's won. Main street goes in `content/rooms/home-red.json`, and wants its own way in and a fight. When it's built, check the camp at Downtown Crossing: it won't open once that platform's hers. To find the next stop use `onward` and `ahead` in `src/rules/track.ts`, because a line can split. A room at a station on two lines says which `line` it's for. Still to come in the cars: Fragile, the wind on the bridge and the train going by |
| `claude/andrew` | The row of steel boxes over the track. Its builder has JFK/UMass next | Drawn. Somebody new is playing it |
| `claude/central` | Both platforms, with the trains going through between them. Its builder has Harvard next, then Porter, Davis and Alewife | Drawn. Somebody new is playing it. Then bring `main` in: `content/tries.json` and `docs/PLAN.md` want both sides |
| `claude/wollaston` | The old lobby, with the rain coming in. Then Quincy Center | Being drawn |
| Nobody's yet | Park Street, Savin Hill, Fields Corner, Shawmut, Ashmont, North Quincy, Quincy Adams and Braintree, Main street at home, and Red's tools, weapons and other bosses | Goes to whoever's free, three builders at most |
| The switchboard | Its better rounds are live, with everything its reader found | [The next part](DECISIONS.md) is powers to find, and a rule of its own for each line. The builder would do the lines' rules first, starting with Orange's third track, and the owner's been asked |
| The customer | The boss at Downtown Crossing that opens the Red Line. It's drawn, and in on the test page only, with `hidden` | It opens once the Reading Express has the jumper cables and the Red Line's stations are done. It still wants sounds of its own and the basement's door |
| `claude/red-drafts` | The drawings the Red Line's were made from | Keep it until the line's open |
| `claude/green-curve`, `claude/streets`, `claude/orange-room`, `claude/orange-looks` | Drawings and tries for later sections | Keep them |

## Small things to fix

Do these between bigger ones. Take a line out when it's done.

- The notice boards on the Red Line's outdoor posts have nothing to read on them, because the spot can't be moved yet. Do it when those stations get rooms of their own.
- The tests in `tests/parts/everywhere.ts` go over every room there is, and take longer with each one. If a part of the checks goes over five minutes, split it again in `scripts/checks.sh`.
- The old escalator at Downtown Crossing was easy for the bots and hard for a clumsier script, most of all on a small phone. See how the owner gets on.
- Whole trips came out about 4 points harder for the bots once there were ten more powers to be offered. Look again when the owner's played with them.
- With the powers somebody would have by then, a middling bot wins more than 90% of the time without using the room's trick at Government Center, Aquarium, Maverick, Airport, Wood Island, Suffolk Downs, Beachmont, Revere Beach, both fights at Orient Heights, Wonderland's midway, and every Orange station from Downtown Crossing to Ruggles. Near home that's fine. Farther out it should climb. Do it in one go once the owner's played them, against [the plan's targets](PLAN.md#how-hard-it-gets).
- Every boss can be beaten with every weapon by a good bot. A middling one never beats Last Stop with the rivet gun, which is the one everybody starts with. Weapons don't have to be level, so wait and see how the owner gets on there.
- Eight fights have changed since they were last saved in `src/bots/fights/`, and nobody has said which numbers are wanted. Two to look at: Assembly with the rivet gun (a win rate of 63% that's now 38%) and Sullivan Square with the pressure washer (100%, now 83%). Play them with more tries first, in case it's luck. The others are the swallowed and packed Blue Line cars with the coil, the department store and pinball cars, and Stony Brook with the washer and the coil.
- Anything as pale as the white outline around her and around growth can lose somebody who's in front of it. On the Red Line that was the mattress. These are as pale, or nearly, by their colors alone, and nobody's looked at them in play. Palest first: the sheets and the washers in the laundry car, the covered machine at home, the last turnstile at Bowdoin, the long table in the living room, the reading sign at Oak Grove, the columns at State, the other turnstiles there, the church in the train set car, the car seats in the break room and the shop wall at home. Stand her and some growth in front of each. If either gets lost, `thin 0.5` in its drawing is what fixed the mattress.
- Five passport facts in Stand Clear have no source we could find, and Kent Street's still says it's going to close. It closed on December 14, 2026.

**Nobody has checked:** Safari, a real controller, a screen reader, or the sound on a phone's speaker.

## Questions for the owner

Nothing waits on these. Whoever's building makes the call that's marked, and the owner can change it.

- Should Corrode and Arc weld stop working on nests? With both at level 2 and the rivet gun, a practiced bot wins 88% of six of the harder fights, against 72% with four other powers, and a middling one 65% against 45%. Without nests it's 75% and 47%. Jumps that don't corrode barely help (84%), and smaller steps for Corrode (83%) only spoil it by itself. If yes, play the far stations again afterward: Stony Brook's hard for a middling one. *Until they say:* no change.
- Is Last Stop a good name for Wonderland's boss? *Until they say:* yes.
- Should packed cars bring growth in at both ends, so the crew key is worth wanting? *Until they say:* yes, on the Blue Line's far half.
- Are the bosses marked *Suggested* in the plan's table right? *Until they say:* yes, and each one gets an outline before it's drawn.
- The name needs a trademark check before launch.
