// Builds a line's folder from the MBTA's own data: its stations, their platforms and the timetable for the next two weeks.
//   npm run line -- Blue content/lines/blue
// Add --timetable to write only the timetable, which is what the weekly refresh does. That's one request for each date, and a whole
// line takes two more. The limit without a key is 20 a minute, so a second line straight after the first has to wait for part of it.
// It never touches stations.json, which is written by hand.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { checkTimetable } from '../src/content/check.ts';
import { serviceDay } from '../src/trains/clock.ts';
import { along } from '../src/trains/timetable.ts';

const [route, folder, only] = process.argv.slice(2);
if (!folder) throw new Error('Usage: npm run line -- <route> <folder> [--timetable]');
const DAYS = 14, TIMEZONE = 'America/New_York';
/** One answer from the MBTA. It asks up to four times if the connection drops, the MBTA has a fault or it's too many requests. */
const api = async (path, tries = 4) => {
  let trouble, pause = 10;
  try {
    const r = await fetch('https://api-v3.mbta.com' + path, { signal: AbortSignal.timeout(30e3) });
    if (r.ok) return await r.json();
    trouble = r.status;
    if (r.status === 429) pause = 61;
    else if (r.status < 500) tries = 1;
  } catch (e) { trouble = e.cause?.code ?? e.message; }
  if (tries === 1) throw new Error(`${trouble} for ${path}`);
  console.warn(`${trouble} for ${path}. Asking again in ${pause} seconds`);
  await new Promise((done) => setTimeout(done, pause * 1e3));
  return api(path, tries - 1);
};

const now = Date.now(), days14 = Array.from({ length: DAYS }, (_, i) => serviceDay(now, TIMEZONE, i));
const calls = [];
for (const { date } of days14) calls.push((await api(`/schedules?filter[route]=${route}&filter[date]=${date}&fields[schedule]=arrival_time,departure_time,direction_id,stop_sequence`)).data);

// A refresh counts along the line's own list of stations, whatever order the MBTA gives them in today.
const line = only === '--timetable' ? JSON.parse(await readFile(`${folder}/line.json`, 'utf8')) : await describe();
const at = new Map(line.stations.flatMap((s, i) => [s.id, ...s.platforms].map((id) => [id, i])));

async function describe() {
  const about = (await api(`/routes/${route}`)).data.attributes;
  const stops = await api(`/stops?filter[route]=${route}&include=child_stops&fields[stop]=name,location_type,vehicle_type`);
  const parts = new Map((stops.included ?? []).map((s) => [s.id, s.attributes]));
  // Every platform for this kind of train, not only the ones in the timetable: the live feed is exact about which end track it's on.
  const platforms = (s) => (s.relationships.child_stops?.data ?? []).map((c) => c.id).filter((id) => parts.get(id)?.location_type === 0 && parts.get(id).vehicle_type === about.type).sort();
  // Some ferry docks have no separate platforms. The dock is the platform.
  const stations = stops.data.map((s, listed) => ({ id: s.id, name: s.attributes.name, platforms: platforms(s).length ? platforms(s) : [s.id], listed }));
  // The game counts direction 1 up the list. The MBTA lists some lines the other way round.
  const where = new Map(stations.flatMap((s, i) => [s.id, ...s.platforms].map((id) => [id, i])));
  const trip = calls.flat().find((c) => c.attributes.direction_id === 1)?.relationships.trip.data.id;
  const along = calls.flat().filter((c) => c.relationships.trip.data.id === trip).sort((a, b) => a.attributes.stop_sequence - b.attributes.stop_sequence).map((c) => where.get(c.relationships.stop.data.id));
  if (along[0] > along.at(-1)) stations.reverse();
  return { id: route, name: about.long_name, color: `#${about.color}`, ends: about.direction_destinations, timezone: TIMEZONE, stations };
}

/** Trips that call at the same stops with the same running times are one pattern with many starting times. */
function patterns(data, start) {
  const trips = new Map(), found = new Map();
  for (const { attributes: a, relationships: r } of data) {
    const i = at.get(r.stop.data.id), id = r.trip.data.id;
    if (i === undefined) throw new Error(`Stop ${r.stop.data.id} is not on ${line.name}. Rebuild the whole line, without --timetable`);
    if (!trips.has(id)) trips.set(id, []);
    trips.get(id).push({ seq: a.stop_sequence, i, minute: (Date.parse(a.departure_time ?? a.arrival_time) - start) / 6e4, direction: a.direction_id });
  }
  for (const stops of trips.values()) {
    stops.sort((a, b) => a.seq - b.seq);
    const [first] = stops, shape = { direction: first.direction, stops: stops.map((c) => c.i), minutes: stops.map((c) => c.minute - first.minute) };
    const key = JSON.stringify(shape);
    if (!found.has(key)) found.set(key, { ...shape, starts: [] });
    found.get(key).starts.push(first.minute);
  }
  return [...found.values()].map((p) => ({ ...p, starts: p.starts.sort((a, b) => a - b) })).sort((a, b) => a.direction - b.direction || b.starts.length - a.starts.length);
}

// The commonest service for each kind of day is the usual one, and a day with trains beats one without. Any date that differs is
// listed by name.
const seen = days14.map((day, i) => ({ ...day, service: JSON.stringify(patterns(calls[i], day.start)) }));
const days = {}, exceptions = {}, names = new Map();
for (const kind of ['weekday', 'saturday', 'sunday']) {
  const counts = Map.groupBy(seen.filter((s) => s.kind === kind), (s) => s.service);
  const [usual] = [...counts].sort((a, b) => (b[0] !== '[]') - (a[0] !== '[]') || b[1].length - a[1].length)[0];
  days[kind] = JSON.parse(usual);
  if (!names.has(usual)) names.set(usual, kind);
}
for (const { date, kind, service } of seen) {
  if (service === JSON.stringify(days[kind])) continue;
  if (!names.has(service)) { names.set(service, `special-${date}`); days[`special-${date}`] = JSON.parse(service); }
  exceptions[date] = names.get(service);
}

/** The stations along each way its trains go: every trip's stops that aren't all on a longer one. The MBTA's own order says which comes first. */
function ways() {
  const all = Object.values(days).flat().map((p) => [...p.stops].sort((a, b) => a - b)), found = [];
  for (const stops of all.sort((a, b) => b.length - a.length)) if (!found.some((run) => stops.every((i) => run.includes(i)))) found.push(stops);
  const listed = (run) => run.map((i) => line.stations[i].listed).sort((a, b) => a - b);
  return found.sort((a, b) => { const x = listed(a), y = listed(b), n = x.findIndex((v, i) => v !== y[i]); return x[n] - y[n]; });
}

// The game trusts the timetable it's built with, so a bad one stops here and the last good one stays.
const timetable = { from: days14[0].date, to: days14.at(-1).date, stations: line.stations.map((s) => s.id), dates: exceptions, days }, wrong = checkTimetable(line, timetable);
if (wrong.length) throw new Error(wrong.join('\n'));

const rows = (o) => JSON.stringify(o, null, 2).replace(/\[\s+([\d.,\s]+?)\s+\]/g, (_, n) => `[${n.replace(/\s+/g, ' ')}]`) + '\n';
await mkdir(folder, { recursive: true });
if (only !== '--timetable') {
  const runs = ways(), minutes = along(days.weekday, line.stations.length, runs), stations = line.stations.map(({ listed, ...s }) => s);
  if (minutes[0] !== 0) throw new Error(`${line.name}: the list has to start at the end that's farthest out, and ${stations[minutes.indexOf(0)].name} is farther than ${stations[0].name}`);
  await writeFile(`${folder}/line.json`, rows({ ...line, stations, ...(runs.length > 1 && { runs: runs.map((run) => run.map((i) => stations[i].id)) }), minutes }));
}
await writeFile(`${folder}/timetable.json`, rows(timetable));
console.log(`${line.name}, ${days14[0].date} to ${days14.at(-1).date}: ${Object.entries(days).map(([d, p]) => `${d} ${p.reduce((n, x) => n + x.starts.length, 0)} trips`).join(', ')}. Different: ${Object.entries(exceptions).map((e) => e.join(' runs as ')).join(', ') || 'none'}`);
