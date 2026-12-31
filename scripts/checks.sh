#!/usr/bin/env bash
# One part of the checks, for GitHub, which gives each a machine of its own. game.test.ts takes longer than all the other files put
# together, so it goes in four. The last is whatever isn't in the others, so a new group of tests is never left out. Keep them all under
# about five minutes: every branch waits for the slowest one.
set -eu
one="the platform's time|beyond a station" two="a new version|past stations that are lit|real trains" three="the switchboard|skipping the wait"
game() { npm test -- tests/game.test.ts -t "$1"; }
case "$1" in
	types) npm run check ;;
	parts) npm test -- tests/parts/ ;;
	others) npm test -- --exclude '**/game.test.ts' --exclude 'tests/parts/**' ;;
	game-1) game "^($one) " ;;
	game-2) game "^($two) " ;;
	game-3) game "^($three) " ;;
	game-4) game "^(?!($one|$two|$three) )" ;;
	*) echo "There's no part called $1"; exit 1 ;;
esac
