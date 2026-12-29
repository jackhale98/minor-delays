-- The database is minor-delays-reports, and this is all that's in it. Run it once on a new one:
--   npx wrangler d1 execute minor-delays-reports --file server/reports.sql
-- `n` counts up, so the server can tell which are the oldest without looking at them all.
CREATE TABLE IF NOT EXISTS reports (n INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, day TEXT NOT NULL, balance TEXT NOT NULL, report TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS reports_by_day ON reports (day);
