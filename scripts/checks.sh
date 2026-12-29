#!/usr/bin/env bash
# Every test, side by side, for GitHub. game.test.ts takes longer than all the others put together, so it goes in three parts of about
# the same length. The third is whatever isn't in the first two, so a new group of tests is never left out.
set -u
ONE="^(the platform's time|beyond a station) " TWO="^(a new version|past stations that are lit|real trains) " THREE="^(?!(the platform's time|beyond a station|a new version|past stations that are lit|real trains) )"
logs=$(mktemp -d) failed=0
run() { local name=$1; shift; npx vitest run --dir tests --testTimeout 60000 "$@" > "$logs/$name" 2>&1; }
run others --exclude '**/game.test.ts' --maxWorkers 2 & others=$!
run game-1 tests/game.test.ts -t "$ONE" & one=$!
run game-2 tests/game.test.ts -t "$TWO" & two=$!
run game-3 tests/game.test.ts -t "$THREE" & three=$!
for part in "others $others" "game-1 $one" "game-2 $two" "game-3 $three"; do
	wait "${part#* }" || failed=1
	echo "== ${part% *}"
	cat "$logs/${part% *}"
done
exit $failed
