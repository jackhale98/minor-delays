#!/usr/bin/env bash
# One part of the checks, for GitHub, which gives each a machine of its own. game.test.ts takes longer than all the other files put
# together, so it goes in three parts of about the same length. The third is whatever isn't in the first two, so a new group of tests is
# never left out.
set -eu
one="the platform's time|beyond a station" two="a new version|past stations that are lit|real trains"
game() { npm test -- tests/game.test.ts -t "$1"; }
case "$1" in
	types) npm run check ;;
	others) npm test -- --exclude '**/game.test.ts' ;;
	game-1) game "^($one) " ;;
	game-2) game "^($two) " ;;
	game-3) game "^(?!($one|$two) )" ;;
	*) echo "There's no part called $1"; exit 1 ;;
esac
