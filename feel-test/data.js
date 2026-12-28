// ---------- the line: real stations, real running times, real trains ----------
// Stations run west to east; the hub is Maverick (4). Hop seconds are the MBTA's midday timetable.
const ST = [
  ['Bowdoin', 'Budget cuts closed it in 1981, and it came back.'],
  ['Government Center', 'It was Scollay Square until 1963.'],
  ['State', 'One entrance is in the basement of the Old State House.'],
  ['Aquarium', 'At 50 feet down, only Porter is deeper.'],
  ['Maverick', 'A track map made of light bulbs shows where the trains are.'],
  ['Airport', 'The first rapid transit line in America to reach a commercial airport.'],
  ['Wood Island', 'The park it was named for was lost to the airport.'],
  ['Orient Heights', 'Blue Line crews report to work here.'],
  ['Suffolk Downs', 'Built like a fortress, with sloping castle walls.'],
  ['Beachmont', 'A rival stop called Ocean Pier once stood just up the line.'],
  ['Revere Beach', 'The summer escape for generations of Bostonians.'],
  ['Wonderland', 'An amusement park stood here from 1906 to 1911.']
];
const HUB = 4, LAST = ST.length - 1;
const EAST = [60, 60, 60, 180, 120, 120, 120, 120, 120, 120, 120]; // hop i to i+1
const WEST = [120, 120, 60, 120, 120, 120, 120, 120, 60, 120, 60]; // hop i+1 to i
const hopSecs = (i, dir) => (dir ? EAST[i] : WEST[i - 1]);
// Departures from Maverick, minutes after midnight, [toward Bowdoin, toward Wonderland], by kind of day.
const TT = {"wk":[[314,324,329,334,339,344,349,353,358,362,366,371,375,379,384,388,392,397,401,405,410,414,418,423,427,431,436,440,444,449,453,457,462,466,470,475,479,483,488,492,496,501,505,509,514,518,522,527,531,535,540,544,548,553,557,561,566,571,576,581,587,592,598,603,609,615,621,626,632,639,645,652,658,665,671,678,684,691,697,704,710,717,723,730,736,743,749,756,762,769,775,782,788,795,801,808,814,821,827,832,837,842,847,852,857,862,868,874,879,884,889,894,899,905,910,915,920,924,928,933,937,942,946,950,954,959,963,967,972,976,980,985,989,994,998,1002,1006,1011,1015,1019,1024,1028,1032,1037,1041,1046,1050,1054,1058,1063,1067,1071,1076,1080,1084,1089,1093,1098,1102,1106,1110,1115,1119,1123,1128,1132,1137,1142,1146,1151,1157,1162,1167,1175,1180,1185,1190,1195,1200,1206,1211,1217,1224,1231,1237,1242,1247,1252,1258,1263,1273,1280,1289,1294,1301,1308,1315,1325,1332,1341,1347,1353,1360,1368,1378,1388,1398,1404,1411,1419,1429,1439,1451,1464,1477],[331,335,339,343,348,353,358,363,368,372,377,381,385,390,394,398,403,407,411,416,420,424,429,433,437,442,446,450,455,459,463,468,472,476,481,485,489,494,498,502,507,511,515,520,524,528,533,537,541,546,550,554,559,563,567,572,576,580,585,589,595,599,605,611,616,621,627,634,639,644,650,657,663,670,676,683,689,696,702,709,715,722,728,735,741,748,754,761,767,774,780,787,793,800,806,813,819,826,832,839,845,850,855,860,865,870,875,880,886,892,897,902,907,912,917,923,928,933,938,942,946,951,955,960,964,968,972,977,981,985,990,994,998,1003,1007,1012,1016,1020,1024,1029,1033,1037,1042,1046,1050,1055,1059,1064,1068,1072,1076,1081,1085,1089,1094,1098,1102,1107,1111,1116,1120,1124,1128,1133,1137,1141,1146,1150,1155,1160,1164,1170,1175,1180,1185,1193,1198,1203,1208,1213,1218,1224,1229,1235,1242,1249,1255,1260,1265,1273,1281,1291,1298,1307,1312,1319,1326,1333,1342,1349,1358,1364,1370,1377,1385,1395,1405,1415,1423,1433,1443,1456,1469,1483,1498]],"sa":[[316,336,345,354,363,372,381,390,399,408,417,426,435,444,453,462,471,480,488,496,503,510,518,525,532,540,547,554,561,569,576,584,592,599,606,613,621,628,636,643,652,659,666,674,681,689,696,704,712,719,726,734,741,749,756,764,772,779,786,794,801,808,816,824,832,839,846,854,861,869,876,884,892,899,907,914,922,929,937,945,952,960,967,975,982,990,997,1005,1012,1019,1027,1034,1042,1049,1057,1064,1071,1079,1086,1094,1101,1109,1116,1123,1131,1138,1145,1152,1160,1167,1175,1182,1190,1197,1204,1212,1219,1227,1234,1242,1249,1256,1264,1271,1279,1286,1294,1301,1308,1316,1323,1330,1337,1345,1352,1360,1367,1375,1382,1389,1397,1404,1412,1419,1427,1435,1444,1454,1464,1476,1490,1505,1520,1535],[343,353,363,372,381,390,399,408,417,426,435,444,453,462,471,480,489,498,506,514,521,528,536,543,550,559,566,573,580,588,595,603,610,618,625,632,640,647,655,662,670,678,685,692,700,707,715,722,730,738,745,752,760,767,775,782,790,798,805,812,820,827,835,842,850,858,865,873,880,888,895,903,911,918,926,933,941,948,956,963,971,978,985,993,1000,1008,1015,1023,1030,1037,1045,1052,1060,1067,1075,1082,1089,1097,1104,1111,1118,1126,1133,1141,1148,1156,1163,1170,1178,1185,1193,1200,1208,1215,1222,1230,1237,1245,1252,1260,1267,1274,1282,1289,1296,1303,1311,1318,1326,1333,1341,1348,1355,1363,1370,1378,1385,1393,1400,1407,1414,1421,1429,1436,1444,1453,1463,1474,1486,1498,1510,1525,1540,1557]],"su":[[372,381,390,399,408,417,426,435,444,453,462,471,480,488,496,503,510,518,525,532,540,547,554,561,569,576,584,592,599,606,613,621,628,636,643,652,659,666,674,681,689,696,704,712,719,726,734,741,749,756,764,772,779,786,794,801,808,816,824,832,839,846,854,861,869,876,884,892,899,907,914,922,929,937,945,952,960,967,975,982,990,997,1005,1012,1019,1027,1034,1042,1049,1057,1064,1071,1079,1086,1094,1101,1109,1116,1123,1131,1138,1145,1152,1160,1167,1175,1182,1190,1197,1204,1212,1219,1227,1234,1242,1249,1256,1264,1271,1279,1286,1294,1301,1308,1316,1323,1330,1337,1345,1352,1360,1367,1375,1382,1389,1397,1404,1412,1419,1427,1435,1444,1454,1464,1476],[391,399,408,417,426,435,444,453,462,471,480,489,498,506,514,521,528,536,543,550,559,566,573,580,588,595,603,610,618,625,632,640,647,655,662,670,678,685,692,700,707,715,722,730,738,745,752,760,767,775,782,790,798,805,812,820,827,835,842,850,858,865,873,880,888,895,903,911,918,926,933,941,948,956,963,971,978,985,993,1000,1008,1015,1023,1030,1037,1045,1052,1060,1067,1075,1082,1089,1097,1104,1111,1118,1126,1133,1141,1148,1156,1163,1170,1178,1185,1193,1200,1208,1215,1222,1230,1237,1245,1252,1260,1267,1274,1282,1289,1296,1303,1311,1318,1326,1333,1341,1348,1355,1363,1370,1378,1385,1393,1400,1407,1414,1421,1429,1436,1444,1453,1463,1474,1486,1498]]};

const API = 'https://api-v3.mbta.com';
const feed = { state: 'trying', at: 0, preds: [], cars: [], alerts: [], alertsAt: 0, fails: 0 };
let skip = 0; // test aid: how far the clock has been pushed on to skip a wait
// A menu opened on the platform holds the trains: the clock lags by as long as it was open. After HOLD they stop waiting and the board is live again.
const HOLD = 12e4; let held = 0, menuAt = 0;
const lag = () => { const m = menuAt ? Date.now() - menuAt : 0; return m > HOLD ? 0 : Math.min(HOLD, held + m); };
const now = () => Date.now() + skip - lag();
const openMenu = () => { menuAt ||= Date.now(); };
const closeMenu = () => { if (menuAt) { held = lag(); menuAt = 0; } };
const letGo = () => { held = 0; menuAt = 0; };

const nyFmt = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' });
function nyParts(t) {
  const p = Object.fromEntries(nyFmt.formatToParts(t).map((x) => [x.type, x.value]));
  return { day: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday), s: +p.hour * 3600 + +p.minute * 60 + +p.second };
}
const clock = (t) => new Date(t).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
/** Every timetabled departure from the hub around t: yesterday's late trains, today's and tomorrow's. */
function timetable(t) {
  const p = nyParts(t), midnight = Math.floor(t / 1000) * 1000 - p.s * 1000, out = [];
  for (const off of [-1, 0, 1]) {
    const day = (p.day + off + 7) % 7, k = TT[day === 0 ? 'su' : day === 6 ? 'sa' : 'wk'];
    for (const dir of [0, 1]) for (const m of k[dir]) out.push({ dir, t: midnight + off * 864e5 + m * 6e4, id: `${day}-${dir}-${m}`, live: false });
  }
  return out;
}
const hash = (s) => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h ^ (h >>> 13)) >>> 0; };
const mid = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };
/**
 * The board. Live predictions first, the timetable after the last of them. What a train carries comes from the train:
 * the longer the gap before it, against what is usual at that hour, the more has boarded and the more there is to win.
 * It is the same for every player.
 */
function departures(t = now()) {
  const tt = timetable(t), all = [];
  for (const dir of [0, 1]) {
    const live = feed.preds.filter((p) => p.dir === dir).sort((a, b) => a.t - b.t), end = live.length ? live[live.length - 1].t + 9e4 : 0;
    const list = [...live, ...tt.filter((x) => x.dir === dir && (!live.length || x.t > end || x.t < Math.min(live[0].t - 9e4, Date.now())))].sort((a, b) => a.t - b.t);
    const gaps = list.map((x, i) => (i ? (x.t - list[i - 1].t) / 6e4 : 0));
    list.forEach((x, i) => {
      const usual = mid(gaps.filter((g, k) => g && g < 40 && Math.abs(list[k].t - x.t) < 45e5)) || gaps[i], k = gaps[i] > 40 ? 1 : gaps[i] / usual;
      all.push({ ...x, gap: gaps[i], usual, load: k < 0.85 ? 0 : k < 1.2 ? 1 : 2, voice: hash(x.id) % 3 });
    });
  }
  return all.sort((a, b) => a.t - b.t);
}
const LOAD = [['Quiet', 0.75, 1], ['Busy', 1, 1], ['Packed', 1.35, 2]]; // word, how much boards, powers at the first stop

/** The kind of shift it is, read from the trains themselves: how often they come, and whether they come at all. */
const SHIFT = {
  rush: { name: 'Rush hour', text: 'Trains every few minutes and the rails at full power. You charge faster. So does the growth.', n: 1.25, hp: 1, spd: 1.12, charge: 1.3 },
  day: { name: 'Daytime', text: 'Steady trains, steady power.', n: 1, hp: 1, spd: 1, charge: 1 },
  late: { name: 'Late evening', text: 'Longer waits. Fewer growths, but each one has had all day to feed.', n: 0.7, hp: 1.6, spd: 1, charge: 1 },
  owl: { name: 'After the last train', text: 'No trains until morning. The tunnels are open, and the growth is asleep. Walk softly.', n: 0.9, hp: 1.15, spd: 1, charge: 1 }
};
function shiftAt(t = now()) {
  const d = departures(t), next = d.find((x) => x.t > t - 15e3);
  if (!next || next.t - t > 40 * 6e4) return 'owl';
  const h = nyParts(t).s / 3600;
  if (h >= 22 || h < 4) return 'late';
  return next.usual && next.usual <= 4.5 ? 'rush' : 'day';
}
/** Test aid: the next moment, from now, that is the kind of shift asked for. */
function nextShift(kind) {
  for (let t = Date.now(), i = 0; i < 7 * 96; i++, t += 9e5) if (shiftAt(t) === kind) return t;
  return Date.now();
}

/** Trains on the line now, as places along it (3.5 is midway between stations 3 and 4), for the bulbs. */
function trainsNow() {
  if (feed.cars.length && !skip && Date.now() - feed.at < 9e4) return feed.cars;
  const t = now(), out = [];
  for (const d of timetable(t)) {
    let left = (t - d.t) / 1000, i = HUB;
    if (Math.abs(left) > 1500) continue;
    const step = d.dir ? 1 : -1;
    if (left >= 0) while (i !== (d.dir ? LAST : 0)) { const h = hopSecs(i, d.dir); if (left < h) break; left -= h; i += step; }
    else while (i !== (d.dir ? 0 : LAST) && left < 0) { i -= step; left += hopSecs(i, d.dir); }
    if (i === (d.dir ? LAST : 0) && left > 90) continue;
    if (left < 0) continue;
    const end = i === (d.dir ? LAST : 0);
    out.push({ dir: d.dir, at: end ? i : i + step * Math.min(1, left / hopSecs(i, d.dir)) });
  }
  return out;
}

const stopIndex = (id) => { const n = +id; return n === 70038 ? 0 : n >= 70039 && n <= 70060 ? 1 + ((n - 70039) >> 1) : -1; };
const PLACE = ['bomnl', 'gover', 'state', 'aqucl', 'mvbcl', 'aport', 'wimnl', 'orhte', 'sdmnl', 'bmmnl', 'rbmnl', 'wondl'];
async function get(path) {
  const r = await fetch(API + path, { signal: AbortSignal.timeout ? AbortSignal.timeout(8000) : undefined });
  if (!r.ok) throw new Error(r.status);
  return r.json();
}
async function pull(cars) {
  if (feed.state === 'off' || document.hidden) return;
  try {
    const [p, v] = await Promise.all([
      get('/predictions?filter[stop]=place-mvbcl&filter[route]=Blue&fields[prediction]=arrival_time,departure_time,direction_id'),
      cars ? get('/vehicles?filter[route]=Blue&fields[vehicle]=label,current_status,direction_id,carriages') : null
    ]);
    const fresh = p.data.filter((x) => x.attributes.departure_time).map((x) => ({
      dir: x.attributes.direction_id, t: Date.parse(x.attributes.departure_time), id: x.relationships.trip.data.id, live: true
    }));
    // The feed drops a train once it has gone. One that is being held for the player hasn't, yet.
    feed.preds = [...feed.preds.filter((o) => lag() && o.t < Date.now() && o.t > now() - 5e3 && !fresh.some((f) => f.id === o.id)), ...fresh];
    if (v) {
      feed.cars = v.data.map((x) => {
        const i = stopIndex(x.relationships.stop?.data?.id), a = x.attributes, back = a.current_status === 'STOPPED_AT' ? 0 : a.current_status === 'INCOMING_AT' ? 0.2 : 0.5;
        return { dir: a.direction_id, at: Math.max(0, Math.min(LAST, i + (a.direction_id ? -back : back))), i, trip: x.relationships.trip?.data?.id, nos: (a.carriages || []).map((c) => String(c.label)) };
      }).filter((x) => x.i >= 0);
    }
    feed.state = 'live'; feed.at = Date.now(); feed.fails = 0;
  } catch (e) {
    // Never reached it: this page can't. Reached it before: keep trying, on the timetable meanwhile.
    if (feed.state !== 'live' && ++feed.fails > 1) feed.state = 'off';
    else if (Date.now() - feed.at > 12e4) { feed.preds = []; feed.cars = []; }
  }
}
// Only trouble with the railway itself can be an event. Anything about people (medical, police, someone on the tracks) never is.
const CAUSES = /^(CONSTRUCTION|MAINTENANCE|ELECTRICAL_WORK|SIGNAL_(PROBLEM|ISSUE)|SWITCH_(PROBLEM|ISSUE)|TRACK_(PROBLEM|WORK)|POWER_PROBLEM|MECHANICAL_(PROBLEM|ISSUE)|DISABLED_TRAIN|TECHNICAL_PROBLEM|TIE_REPLACEMENT|WEATHER|SEVERE_WEATHER|SNOW|HIGH_WINDS|SLIPPERY_RAIL|ICE_IN_HARBOR)$/;
const PEOPLE = /medical|police|person|passenger|injur|emergency|ambulance|fire|smoke|fatal|unauthori[sz]ed|trespass|investigat|struck|collision/i;
const LIFTS = /^(ELEVATOR_CLOSURE|ESCALATOR_CLOSURE|STATION_ISSUE)$/;
const KIND = {
  dark: ['Power cut', 'The lights are out for the whole shift.'],
  held: ['Held in the tunnel', 'Every stretch of track takes half as long again.'],
  live: ['Short circuit', 'Patches of floor turn live.']
};
function eventOf(id, at) {
  const e = at.effect, i = (at.informed_entity || []).map((x) => PLACE.indexOf(String(x.stop || '').replace('place-', ''))).find((x) => x >= 0);
  if (i === undefined || PEOPLE.test(at.header + ' ' + (at.description || ''))) return null;
  if (!CAUSES.test(at.cause) && !(LIFTS.test(e) && at.cause === 'UNKNOWN_CAUSE')) return null;
  const kind = /DELAY|SCHEDULE|TRACK_CHANGE|SERVICE_CHANGE/.test(e) ? 'held' : /ELEVATOR|ESCALATOR|ISSUE/.test(e) ? 'live' : 'dark';
  return { id, i, kind, text: at.header };
}
async function pullAlerts() {
  if (feed.state !== 'live' || document.hidden || Date.now() - feed.alertsAt < 12e4) return;
  feed.alertsAt = Date.now();
  try {
    const j = await get('/alerts?filter[route]=Blue&filter[datetime]=NOW');
    feed.alerts = j.data.map((x) => eventOf(x.id, x.attributes)).filter(Boolean);
  } catch (e) { /* the next look will do */ }
}
/** How long the train you're on will really take to each stop, if the feed says; else null. */
async function rideTimes(d) {
  if (!d.live || feed.state !== 'live') return null;
  try {
    const j = await get(`/predictions?filter[trip]=${encodeURIComponent(d.id)}&fields[prediction]=arrival_time,departure_time`);
    const at = {};
    for (const x of j.data) { const i = stopIndex(x.relationships.stop?.data?.id), t = Date.parse(x.attributes.arrival_time || x.attributes.departure_time); if (i >= 0 && t) at[i] = t; }
    return at;
  } catch (e) { return null; }
}
