-- The database is minor-delays-reports, and this is all that's in it. Run it once on a new one:
--   npx wrangler d1 execute minor-delays-reports --file server/reports.sql
CREATE TABLE IF NOT EXISTS reports (id TEXT PRIMARY KEY, day TEXT NOT NULL, balance TEXT NOT NULL, report TEXT NOT NULL) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS reports_by_day ON reports (day);
