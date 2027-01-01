# Minor Delays

A pixel-art roguelite on real MBTA trains. Read [docs/PLAN.md](docs/PLAN.md) before designing or building anything, and [docs/DECISIONS.md](docs/DECISIONS.md) before suggesting a change of direction. [docs/WORK.md](docs/WORK.md) has what's being built now, what's next, and how a section gets made.

## Where things are

- `feel-test/`: the throwaway demo that proved the fight is fun. Plain HTML and JavaScript with no build step. It's the reference for how the game should feel, not for its numbers: the real game is balanced on its own. It's published at `feel-test/`. Fix what's broken, but don't build the real game on it.
- `index.html` and `src/front/`: the front page, which is what the site opens on. Its Play button goes to the game. `scripts/front.ts` gives it only the drawings it shows. `still.webp` and `still-upright.webp` are pictures of its first screen, so take them again when that car's art changes. No drawing or joke goes on it without the owner's yes.
- `play/`: the page for the real game, built from `src/play/`. Add `?test` to its address for buttons on the map that change the hour or put any monster in a car. `?test&room=car-beach` opens any one room, and pausing there lets you choose another, the station, the sky, the weapon, the growth and a power to try. The address follows, so it can be sent to somebody.
- `art/`: every drawing, as rows of letters with notes. `palette.txt` says what each letter is. A weapon, enemy or thing uses the drawing with its own id. `pages/` has what can be read, up close, under the id of the thing it's found on. `shells/` is what growth wears and `twists/` what sticks out of it: read [docs/MONSTERS.md](docs/MONSTERS.md) before adding one. `art/map/` has the marks for home, camp and trouble. A file that says it's a stand-in hasn't been approved. `home/kit.json` places what's drawn at home that isn't a thing, and how the light comes back with the stations. `places/<line>-plain/` is a line's own plain platform, for its stations in a tunnel that have no folder. Without one they have the stand-ins.
- `content/`: what's in the game. A file's name is its id, and adding a file adds it to the game.
  - `home.json`: the station shifts start from. It can move.
  - `lines/<line>/`: a line's stations (`line.json`), their real facts (`stations.json`), its timetable, which real car is which (`cars.json`), and what its cars and tunnels are made of and its growth wears (`places.json`). Adding a folder adds a line. `rideable` in `src/content/index.ts` says which ones you can ride, and the map only opens those.
  - `map/`: how the wall map is drawn. `ground.json` is the water, and `lines/<line>.json` is a line's shape and colors. A line you can't ride yet has its stations' names in here too.
  - `upgrades/`: what's for sale at home, one file each. A price in cents is for the workbench, and one in tickets for the fare machine.
  - `weapons/`, `powers/`, `enemies/`, `twists/` (a small change to how an enemy plays), `rooms/` and `things/` (what stands, lies or hangs in a room). `finds/` is what people left behind, which is what a trip earns, and `keeps/` what there is to bring home, one at each station. `shifts.json` has the kinds of shift, train loads and alerts. In a room, `box` gives a thing walls, `toTheTracks` lets them reach the platform's edge, and `does` lists what the room does by itself, such as doors that open. `sounds/` is what a room's sounds are made of, by the names its file calls them. A stretch of line can have a `does` for its cars, in `places.json`.
  - `alerts.json`: how a real alert is told in the game: what's swapped for what, in the order it's tried, the plain words for one that nothing fits, and what the growth gets into. Which alerts are let in is `src/trains/alerts.ts`, and what makes one harmless is `src/trains/harmless.ts`.
  - `beyond/`: the places to explore from stations, by station id. A recipe deals out the rooms, or they're laid out by hand. `turns` is what changes for good once the tool in a place is found. `tools/` is what she finds down there and keeps, and what each one does. `barriers/` is what blocks the way between rooms, and which tools open it.
- `src/content/`: loads the content and checks it, with a file in `checks/` for each kind of thing. `src/trains/`: everything about real trains. It knows nothing of the game's rules or the screen.
- `src/rules/`: the fight and the shift. `content.ts` says what a content file can hold, `weapons.ts` what each weapon part does, `growth.ts` how enemies behave, `habits.ts` the odder things some of them do, `surroundings.ts` what happens when a hit meets water, panels or wires, `key.ts` what can be locked in a fight, `boss.ts` what a boss does, `inside.ts` one that's inside something, `powered.ts` one that's fed by things she can switch off, `parts.ts` what a room does by itself, with a file for each part in `parts/`, `course.ts` the way round a track or a loop of rails, `fling.ts` growth that's been thrown, `shop.ts` what she can buy and what it takes, and `report.ts` what a finished shift leaves behind for balancing.
- `src/map/`: the wall map: where everything on it goes, and painting it. It takes its lines, stations and marks from what it's given and names none of them. `src/play/WallMap.svelte` is the page.
- `src/art/`: reads the drawings and checks them. Each line's come in a file of their own, when she's heading there: `scripts/by-line.ts` works out which those are, and `src/play/deliveries.ts` gets them. `src/drawing/`: puts a fight on screen. It reads the rules' state and never changes it. `scene.ts` says what goes on top of what, and `her.ts`, `things.ts`, `growths.ts`, `water.ts`, `dark.ts` and `ways.ts` draw it. `bosses.ts` says which drawing a boss has. `parts/` has a file for each part of a room, with the same name as its rules.
- `music/`: the tune, as text, and what each sound is made of. `src/music/`: reads the tune, decides what's played next and makes the notes. `src/play/music.ts` says what it follows.
- `src/play/`: joins it all: controls, live trains at the platform, saves, sounds and screens. Fights are drawn on a plain canvas, and the menus are Svelte. `game.svelte.ts` is one game from home and back, and these do some of its jobs: `trains.svelte.ts` the trains at the platform, `alerts.svelte.ts` what the MBTA has posted, `switchboard.svelte.ts` the switchboard, `house.svelte.ts` what's hers at home and the shop, `downloads.svelte.ts` other lines' drawings and new versions, and `test-page.svelte.ts` whatever `?test` can do. `part.ts` says how they fit together.
- `src/bots/`: a middling player that finishes thousands of shifts, for spotting content that's far too strong or too weak. `career.ts` plays one person's trips in a row, spending as they go. `fights.ts` plays every fight on its own, and `fights/` is how they last went, with a file for each station and each kind of ride.
- `art/logo.txt`: the logo. `scripts/logo.ts` makes the name on the front page and every icon from it when the site's built.
- `server/`: the only part of the site that isn't a file. It takes trip reports from the game and keeps them in a Cloudflare database. A new field in `src/rules/report.ts` also goes in its `FIELDS`, or the server turns the report away.
- `public/`: font licenses, copied to the site as they are.
- `tests/`: run on recorded feed data in `tests/recorded/`. `tests/game/` plays the whole game with a pretend clock, feed and device, a file for each of its jobs.
- `docs/`: the plan, the decision log, the work under way and the rules for writing. `PARTS.md` is the work going on now to build places from shared parts. Read it before making a station, a hazard or a room.

The first three stages of the plan are being built side by side. [Where it is now](docs/PLAN.md#where-it-is-now) lists what can be played, what's made and waiting, and what's next. Change it in the pull request that makes it out of date.

## Rules that don't bend

- **Real trains matter.** Before adding a feature, ask whether it would play the same with made-up trains. If it would, rework it or drop it.
- **Content is files.** The rules code never names a particular weapon, enemy, car or station.
- **Rules know nothing of screens, clocks or networks.** They take a seed and inputs, and the same start always plays out the same way.
- **Alerts involving people never appear in the game**: medical, police, someone on the tracks. When unsure, leave the alert out. The words that keep one out are in `src/trains/harmless.ts`, with the short list of the railway's own reasons. One that gives any other reason is left out too.
- **Station facts need a source.** Never invent one. Jokes and story belong to characters.
- **Don't explain.** Read [docs/COPY.md](docs/COPY.md) before writing anything a player sees.
- **IDs never change.** Stations use the MBTA's own. Retired content is hidden, not deleted.
- **The MBTA allows 20 requests a minute per internet address** without a key, and people on the same Wi-Fi share that. One request covers a whole line, so never ask for one station or one train. While the whole map is open, one request for every line takes its place. Fetch only when a choice depends on it. Always have the timetable to fall back on, and say so on screen.
- **Tests never use the live feed.** Use recorded days.

## Commands

```
npm ci
npm run dev      # the front page is at /, and the game at /play/
npm run check    # types
npm test                   # GitHub runs the same tests in parts, with scripts/checks.sh
npm run build
npm run site               # the whole site in _site, as it's published
npm run bots               # win rates for every weapon
npm run bots -- 60 day busy everything     # the same with things bought: nothing, half, everything or ids
npm run beyond -- place-aqucl              # lay out a place under a station again. Only before anyone has played there: it moves the doors
npm run look -- car-beach flooded-tank hour=night size=667x290     # pictures of rooms, in pictures/. `all` is every room
npm run career -- 20       # how many trips it takes to light the line and buy it all
npm run far                # how often two bots light a station, by how far out it is
npm run fights             # every fight on its own with every weapon, and what's changed since the last time it was saved
npm run fights -- powers   # what each power does by itself
npm run record -- before   # write down how a few hundred shifts go, in every room. `after before` writes another and says what differs
npm run line -- Blue content/lines/blue    # rebuild a line's stations and timetable from the MBTA
```

Pushing to `main` publishes the site: Cloudflare builds it with `scripts/site.mjs` and puts it at delays.standclear.org (`wrangler.jsonc`), and every other branch gets a link of its own. The first address, on GitHub Pages, only sends people there (`moved/`). The site's also rebuilt every Monday with fresh timetables, and phones fetch their line's file from `timetables/` once a week. A game that's open notices a new version of its page (`scripts/version.ts`) and asks to reload. New timetables or docs don't count as one.

## Working here

- Work is done a section at a time, and [docs/WORK.md](docs/WORK.md) has the steps and what's worth stopping to ask the owner. One station or feature to a pull request. Say what you checked, what you didn't, and what you decided.
- Build each piece for the finished game: several lines, a boss for each, eight tools, many more weapons. A stand-in uses the same files and the same code as the real thing. Never assume one line, one station or home's line.
- Whoever made something doesn't sign it off. Use a separate reviewer for fights, saves, train times and new art. Small changes, such as wording, spacing and one-line fixes, only need testing.
- Start every brief and review with what the player should see and feel, and play it before reading the code. A review blocks only on what a player would notice, a stuck trip or a lost save.
- Whether it's fun and whether the art is good are the owner's calls. Bring them a finished section to play, and do what they ask for before anything new.
- Check any screen you touch at phone sizes with the browser's bars showing: 667 x 290 and 568 x 260 sideways, and as an iPhone Home Screen app, 852 x 393 with 59 kept clear at each side. Held upright, the game asks you to turn your phone, and the front page works as it is. Look for text that overlaps, wraps badly or leaves its box.
- The front page runs on the game's rules and drawings. Change either, and open the front page as well as the game.
- This repository is public. Never commit keys, email addresses or anything personal.

The feel test needs no build: run `python3 -m http.server 8000` and open `http://localhost:8000/feel-test/`.
