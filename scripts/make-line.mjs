// Builds a line's folder from the MBTA's own data: its stations, their platforms and the timetable for the next two weeks.
//   npm run line -- Blue content/lines/blue
// Add --timetable to write only the timetable, which is what the weekly refresh does. It makes one request for each date plus
// two, inside the keyless limit of 20 a minute. It never touches stations.json, which is written by hand.
import { mkdir, writeFile } from 'node:fs/promises';

const [route, folder, only] = process.argv.slice(2);
if (!folder) throw new Error('Usage: npm run line -- <route> <folder> [--timetable]');
const DAYS = 14;
const api = async (path) => {
  let r = await fetch('https://api-v3.mbta.com' + path);
  if (r.status === 429) { await new Promise((done) => setTimeout(done, 61e3)); r = await fetch('https://api-v3.mbta.com' + path); }
  if (!r.ok) throw new Error(`${r.status} for ${path}`);
  return r.json();
};

const about = (await api(`/routes/${route}`)).data.attributes;
const stops = await api(`/stops?filter[route]=${route}&include=child_stops&fields[stop]=name`);
const stations = stops.data.map((s) => ({ id: s.id, name: s.attributes.name, platforms: new Set() }));
const at = new Map(stops.data.flatMap((s, i) => [[s.id, i], ...s.relationships.child_stops.data.map((c) => [c.id, i])]));

/** Trips that call at the same stops with the same running times are one pattern with many starting times. */
async function patterns(date) {
  const { data } = await api(`/schedules?filter[route]=${route}&filter[date]=${date}&fields[schedule]=arrival_time,departure_time,direction_id,stop_sequence`);
  // Schedules count from noon minus twelve hours, so that days when the clocks change still work.
  const offset = data[0].attributes.departure_time.slice(-6), start = Date.parse(`${date}T12:00:00${offset}`) - 12 * 36e5;
  const trips = new Map();
  for (const { attributes: a, relationships: r } of data) {
    const stop = r.stop.data.id, i = at.get(stop);
    if (i === undefined) throw new Error(`Stop ${stop} is not on ${route}`);
    stations[i].platforms.add(stop);
    const id = r.trip.data.id, time = Date.parse(a.departure_time ?? a.arrival_time);
    if (!trips.has(id)) trips.set(id, []);
    trips.get(id).push({ seq: a.stop_sequence, i, minute: (time - start) / 6e4, direction: a.direction_id });
  }
  const found = new Map();
  for (const calls of trips.values()) {
    calls.sort((a, b) => a.seq - b.seq);
    const first = calls[0], stopsAt = calls.map((c) => c.i), minutes = calls.map((c) => c.minute - first.minute);
    const key = JSON.stringify([first.direction, stopsAt, minutes]);
    if (!found.has(key)) found.set(key, { direction: first.direction, stops: stopsAt, minutes, starts: [] });
    found.get(key).starts.push(first.minute);
  }
  return [...found.values()].map((p) => ({ ...p, starts: p.starts.sort((a, b) => a - b) })).sort((a, b) => a.direction - b.direction || b.starts.length - a.starts.length);
}

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date());
const dates = Array.from({ length: DAYS }, (_, i) => new Date(Date.parse(`${today}T12:00:00Z`) + i * 864e5).toISOString().slice(0, 10));
const kindOf = (date) => ({ 0: 'sunday', 6: 'saturday' })[new Date(`${date}T12:00:00Z`).getUTCDay()] ?? 'weekday';
const seen = [];
for (const date of dates) seen.push({ date, kind: kindOf(date), service: JSON.stringify(await patterns(date)) });

// The commonest service for each kind of day is the usual one. Any date that differs is listed by name.
const days = {}, exceptions = {}, names = new Map();
for (const kind of ['weekday', 'saturday', 'sunday']) {
  const counts = Map.groupBy(seen.filter((s) => s.kind === kind), (s) => s.service);
  const [usual] = [...counts].sort((a, b) => b[1].length - a[1].length)[0];
  days[kind] = JSON.parse(usual);
  if (!names.has(usual)) names.set(usual, kind);
}
for (const { date, kind, service } of seen) {
  if (service === JSON.stringify(days[kind])) continue;
  if (!names.has(service)) { names.set(service, `special-${date}`); days[`special-${date}`] = JSON.parse(service); }
  exceptions[date] = names.get(service);
}

const rows = (o) => JSON.stringify(o, null, 2).replace(/\[\s+([\d.,\s]+?)\s+\]/g, (_, n) => `[${n.replace(/\s+/g, ' ')}]`) + '\n';
await mkdir(folder, { recursive: true });
if (only !== '--timetable') await writeFile(`${folder}/line.json`, rows({
  id: route, name: about.long_name, color: `#${about.color}`, ends: about.direction_destinations, timezone: 'America/New_York',
  stations: stations.map((s) => ({ ...s, platforms: [...s.platforms].sort() }))
}));
await writeFile(`${folder}/timetable.json`, rows({ from: dates[0], to: dates.at(-1), dates: exceptions, days }));
console.log(`${about.long_name}, ${dates[0]} to ${dates.at(-1)}: ${Object.entries(days).map(([d, p]) => `${d} ${p.reduce((n, x) => n + x.starts.length, 0)} trips`).join(', ')}. Different: ${Object.entries(exceptions).map((e) => e.join(' runs as ')).join(', ') || 'none'}`);
