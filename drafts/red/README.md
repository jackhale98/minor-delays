# The Red Line, drafts

Nothing here is in the game. The folders are laid out like the project's own, so a file moves to the same path when it's wanted.

- `colors.txt`: what the line adds to `art/palette.txt` and `art/shades.txt`. The paint leans to orange and growth leans to purple. In the dark it goes brown, and growth doesn't.
- `art/places/red-plain/`: a plain platform. The game draws every line's plain platform in code, so using this one needs a way for a line to have a folder of its own. The sign is 86 wide, so the longest names need a longer one.
- `art/places/red-car/`: the car. Its pieces have the Orange car's names and sizes, so `art/places/orange-car/kit.json` fits. `folded` is a bay with the seats taken out. It's drawn from memory and not from a photo.
- `art/things/`: the post, the seats, and the three things that roll.
- `art/shells/`: what growth wears. They have every pose the crawler, lamp-eater, door-holder and feeder ask for, and go on with the code that's there now. In `content/lines/red/places.json` they're `"crawler": "box"`, `"lamp-eater": "lampshade"`, `"door-holder": "fridge-door"` and `"feeder": "power-strip"`.
- `ideas/basement/`: three rough ideas for the boss in the bargain basement at Downtown Crossing, and the room to look at them in. The owner picks one and the other two go. Each has a look for full price, 25, 50 and 75 percent off, and what the jumper cables start. They're rough, and nothing in the game can read them yet.
