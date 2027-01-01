#!/usr/bin/env bash
# One part of the checks, for GitHub, which gives each a machine of its own. They all take about as long as each other, under about five
# minutes, because every branch waits for the slowest one. `game-2` is whatever in tests/game/ isn't in `game-1`, and `others` whatever
# isn't in any folder here, so a new file of tests is never left out. GitHub's log says how long each file took. Most of what's in
# `game-1` is long, so if `game-2` gets much slower, one of its files goes the other way.
set -eu
first="alerts past-lit platform switchboard"
case "$1" in
	types) npm run check ;;
	parts-1) npm test -- tests/parts/ --shard 1/3 ;;
	parts-2) npm test -- tests/parts/ --shard 2/3 ;;
	parts-3) npm test -- tests/parts/ --shard 3/3 ;;
	game-1) npm test -- $(for f in $first; do echo "tests/game/$f.test.ts"; done) ;;
	game-2) npm test -- tests/game/ $(for f in $first; do echo "--exclude game/$f.test.ts"; done) ;;
	others) npm test -- --exclude 'parts/**' --exclude 'game/**' ;;
	*) echo "There's no part called $1"; exit 1 ;;
esac
