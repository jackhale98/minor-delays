# The Red Line, drafts

Nothing here is in the game. The folders are laid out like the project's own, so a file moves to the same path when it's wanted.

- `colors.txt`: what the line adds to `art/palette.txt` and `art/shades.txt`. The paint leans to orange and growth leans to purple. In the dark it goes brown, and growth doesn't.
- `art/places/red-plain/`: a plain platform. The game draws every line's plain platform in code, so using this one needs a way for a line to have a folder of its own. The sign is 86 wide, so the longest names need a longer one.
- `art/places/red-car/`: the car. Its pieces have the Orange car's names and sizes, so `art/places/orange-car/kit.json` fits. `folded` is a bay with the seats taken out. It's drawn from memory and not from a photo.
- `art/things/`: the post, the seats, and the three things that roll.
- `art/shells/`: what growth wears. They have every pose the crawler, lamp-eater, door-holder and feeder ask for, and go on with the code that's there now. In `content/lines/red/places.json` they're `"crawler": "box"`, `"lamp-eater": "lampshade"`, `"door-holder": "fridge-door"` and `"feeder": "power-strip"`.
- `ideas/basement/`: the boss that opens the line, in the bargain basement at Downtown Crossing. The owner picked it. It's rough, one frame of each pose, and nothing in the game can read it yet. It's for trying the fight with.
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
