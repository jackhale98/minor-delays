-- The database is minor-delays-reports, and this is all that's in it. `reports` has the newest trips, and `summaries` every day there's been. Run it once on a new one:
--   npx wrangler d1 execute minor-delays-reports --file server/reports.sql
-- `n` counts up, so the server can tell which are the oldest without looking at them all.
CREATE TABLE IF NOT EXISTS reports (n INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, day TEXT NOT NULL, balance TEXT NOT NULL, report TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS reports_by_day ON reports (day);
CREATE TABLE IF NOT EXISTS summaries (day TEXT NOT NULL, version INTEGER NOT NULL, what TEXT NOT NULL, which TEXT NOT NULL, trips INTEGER NOT NULL, home INTEGER NOT NULL, amount REAL NOT NULL, PRIMARY KEY (day, version, what, which)) WITHOUT ROWID;
-- Every set of numbers the game's been played with. `made` is the commit it was first seen in, so what changed between two of them is:
--   git diff <made> <made> -- content src/rules
CREATE TABLE IF NOT EXISTS versions (version INTEGER PRIMARY KEY, balance TEXT NOT NULL UNIQUE, since TEXT NOT NULL, made TEXT NOT NULL);
