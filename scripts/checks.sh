#!/usr/bin/env bash
# One part of the checks, for GitHub, which gives each a machine of its own. They all take about as long as each other, about three or four
# minutes, because every branch waits for the slowest one. `rest` is whatever isn't in the others, so a new file of tests is never left
# out. If one gets a lot slower, GitHub's log says how long each file took: move one from the slowest to the quickest.
set -eu
game="game/home game/switchboard game/trains game/trip" long="boss deliveries fight grows map nests powered rooms soundtrack"
files() { for f in $1; do echo "tests/$f.test.ts"; done; }
without() { for f in $1; do echo "--exclude $f.test.ts"; done; }
case "$1" in
	types) npm run check ;;
	parts-1) npm test -- tests/parts/ --shard 1/2 ;;
	parts-2) npm test -- tests/parts/ --shard 2/2 ;;
	game) npm test -- $(files "$game") ;;
	long) npm test -- $(files "$long") ;;
	rest) npm test -- --exclude 'parts/**' $(without "$game $long") ;;
	*) echo "There's no part called $1"; exit 1 ;;
esac
