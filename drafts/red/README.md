# The Red Line, drafts

Nothing here is in the game. The folders are laid out like the project's own, so a file moves to the same path when it's wanted.

- `colors.txt`: what the line adds to `art/palette.txt` and `art/shades.txt`. The paint leans to orange and growth leans to purple. In the dark it goes brown, and growth doesn't.
- `art/places/red-plain/`: a plain platform. The game draws every line's plain platform in code, so using this one needs a way for a line to have a folder of its own. The sign is 86 wide, so the longest names need a longer one.
- `art/places/red-car/`: the car. Its pieces have the Orange car's names and sizes, so `art/places/orange-car/kit.json` fits. `folded` is a bay with the seats taken out. It's drawn from memory and not from a photo.
- `art/things/`: the post, the seats, and the three things that roll.
- `art/shells/`: what growth wears. They have every pose the crawler, lamp-eater, door-holder and feeder ask for, and go on with the code that's there now. In `content/lines/red/places.json` they're `"crawler": "box"`, `"lamp-eater": "lampshade"`, `"door-holder": "fridge-door"` and `"feeder": "power-strip"`.
- `ideas/basement/`: the boss that opens the line, in the bargain basement at Downtown Crossing, and the room to look at it in. The owner picked it. It's rough, one frame of each pose, and nothing in the game can read it yet.
  - `customer.txt`: four of them on each other's shoulders in one big wool coat in a loud check. It stays buttoned up, and the others look out between the buttons. Full price, 25, 50 and 75 percent off, walking, about to swing the bag, the swing, wobbling, in a heap and asleep.
  - `polisher.txt`: the floor polisher the jumper cables start. Dead, running, and the three ways it can be about to go.

  | In pixels | Hat above the floor | Coat on the floor | Farthest an arm gets from its middle |
  | --- | --- | --- | --- |
  | Full price | 168 | 200 wide | 187, and 213 in the swing |
  | 25 percent off | 143, with the tag | 212 wide | 187 |
  | 50 percent off | 111, with the tag | 240 wide | 189 |
  | 75 percent off | 85, with the tag | 272 wide | It keeps them on the coat |

  She's 25 high. At 568x260 the whole room is 568 wide, and the coat takes about a third of it at full price.

  The bag lands between 160 and 210 from its middle. In the wind-up there's nothing over that bit of floor, and all four are looking at it, so there's room for a mark.
