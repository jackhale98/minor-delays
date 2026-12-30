# Work under way

What's being built, by whom, in what order, and how. [PLAN.md](PLAN.md) says what the game is, and [DECISIONS.md](DECISIONS.md) what's been decided. If you're picking this up with no memory of it, read those two, then start here.

Whoever is running the work keeps this page true. Builders don't edit it. They report, and the page changes when their work goes in.

## How a section gets made

The owner's call, December 29, 2026: build a whole section, get it into a good state, and then they play it and ask for changes. Before that they were asked about every picture and every rough version, and that was most of the wait.

1. **One builder has a section,** such as the rest of the Blue Line's fights, and one branch at a time. The plan already says what each stop is. They choose the details themselves.
2. **They build it from [shared parts](PARTS.md),** drawings and sounds included, station by station. Each station goes into `main` when it's finished, so branches stay short. A line that isn't open yet stays shut until its section's done.
3. **They play it by touch** at 852 x 393 and 568 x 260, look at their own pictures, and run the bots. Anything that changes a fight, a weapon, a power or what's for sale also gets [`npm run fights`](#balance).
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

## Balance

`npm run fights` plays every fight on its own, with every weapon, a middling bot and a practiced one. They go in with full health and what somebody would have by then. It says how often they win, how many cells it costs and how long it takes, then two lists: what stands out, and what's changed since it was last saved in `src/bots/fights.json`.

- Run it before and after. If something moved that you didn't mean to move, fix that or say why in the pull request.
- `npm run fights -- save` once the new numbers are the ones we want, and put the file in the same pull request. If `main` has a newer one, take that and save again.
- `npm run fights -- powers` says what each power does by itself. One that's far ahead of the rest is the only one worth taking, and one that does nothing for either weapon isn't worth a card.
- `'patch={"enemies":{"crawler":{"health":9}}}'` tries a number without changing a file.
- `npm run far` and `npm run career` are for whole trips and a whole playthrough, against [the plan's targets](PLAN.md#how-hard-it-gets). They take longer. Run them at the end of a section.
- Bots find what's far too strong or too weak. They don't know what's fun, and they miss tricks people find. The owner's own playing counts for more.

## The sections, in order

| | Section | What's in it | State |
| --- | --- | --- | --- |
| 1 | **The rest of the Blue Line** | Fights at Revere Beach, Orient Heights, Maverick, Bowdoin, Beachmont and Wonderland. The second and third bosses, in the yard at Orient Heights and at the fairground. The crew key, and the hook and line. The switch room at Airport. The fire hose. Growth on the platform at every station with a room | Being built |
| 2 | **Orange, from home to Oak Grove** | The boss at the platform, the gate, eight cars of its own, the stations from Haymarket out, their finds, the Reading Express, the jumper cables, the track hammer, and what the line adds to buy | Being built |
| 3 | **Orange, from home to Forest Hills** | The other 11 stations, the pry bar, and the rooms at home they fill | Next |
| 4 | **Red** | [The list](PLAN.md#what-youd-recognize-at-each-red-line-station), Main street at home, and both ends of the line. Then Mattapan | Agreed, not started |
| 5 | **Saves on every device** | Passkeys from Stand Clear, one save per trip. The purse has to keep what was earned and what was spent first | Not started |
| 6 | **Green** | A generator for streets and stops, and the few made by hand | Two streets and the curves are drawn |
| 7 | **Ferries, then Commuter Rail** | Every dock and every last stop has an idea in the plan | Not started |

Tidying that makes the next section quicker comes between sections, when few branches are open: [steps 2 to 4 of the shared parts](PARTS.md#the-steps), and splitting `game.svelte.ts`.

## Now

| Branch | What it is | Left to do |
| --- | --- | --- |
| `claude/beachmont`, then Wonderland's station, then its boss | Blue fights | Beachmont's being built. How Last Stop goes is in [the plan](PLAN.md). The station with its carousel is one pull request, and the boss and the way down are the next |
| No branch yet | New drawings for the rooms at Government Center, Airport and Suffolk Downs, which still use stand-ins | After Wonderland |
| A branch of its own | Schedule Adjustment, the runaway train in the yard at Orient Heights. The crew key moves from the crew room to its cab, and it takes the boots to reach. The owner's seen how it goes and said yes | Being built |
| No branch yet | Packed cars on the far half of the Blue Line | After Schedule Adjustment |
| `claude/two-tabs` | The game open in two tabs at once, without one writing over the other | In review |
| Orange stations, one branch each | Haymarket, North Station, Community College, Sullivan Square, Assembly, Wellington, Malden Center, then Oak Grove and the Reading Express | Haymarket's had its review, and the carts are being made harder to miss |
| `claude/green-curve`, `claude/streets`, `claude/orange-room`, `claude/orange-looks` | Drawings and tries for later sections | Keep them |

## Small things to fix

Do these between bigger ones. Take a line out when it's done.

- The tool pick-up makes no sound when it wakes something, and a controller's Y picks up a tool but doesn't close its screen.
- The front page's sign says "No trains right now" when there are shuttle buses.
- With trains due both ways at once, the switchboard closes for yours in the middle of a round and never says how that round went. It still pays.
- With two tabs open, an old tab can put its save over a newer one.
- At 568 x 260, "Get in the water." can cover part of a puddle, and the cord button covers a sliver of the bus.
- Alerts about a private event still get in.
- "Dash into the screens." stays up for 20 seconds or more. In the movies it's telling her to put the picture out.
- `npm run fights` only rides in the Orange Line's plain cars, so it can't say whether one of the eight special ones has got harder.
- `npm run fights` never plays the switch room at Airport, because it's behind another room. Its numbers are in its pull request, #141.
- Whole trips came out about 4 points harder for the bots once there were ten more powers to be offered. Look again when the owner's played with them.
- Wonderland trains at State often have no number on the sign if the last switchboard round starts more than 80 seconds out.
- A platform's sky only changes when you walk into a room.
- Someone who has the boots but never found Wood Island's page meets it behind live water and two nests.
- Close the game between a boss's three powers and it offers all three choices again.
- The departures board covers her in the stairs room under Aquarium.
- The fare machine is dim on the first night. The controller can't reach "Read more".
- Five passport facts in Stand Clear have no source we could find, and Kent Street's still says it's going to close. It closed on December 14, 2026.

**Nobody has checked:** Safari, a real controller, a screen reader, or the sound on a phone's speaker.

## Questions for the owner

Nothing waits on these. Whoever's building makes the call that's marked, and the owner can change it.

- Is Last Stop a good name for Wonderland's boss? *Until they say:* yes.
- Should packed cars bring growth in at both ends, so the crew key is worth wanting? *Until they say:* yes, on the Blue Line's far half.
- The name needs a trademark check before launch.
