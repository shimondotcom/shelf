// Collects Israel's public street bookcases from OpenStreetMap into supabase/bookcases.json, which
// is published with this code because the ODbL asks for that. Photos come only from Wikimedia
// Commons, with the name and license they require.
//   node scripts/bookcases.mjs            fetch again and write the file
//   node scripts/bookcases.mjs --sql      print the SQL that brings the bookcases table up to date
// Run the SQL in Supabase. A bookcase that's no longer in the file is marked gone and keeps its row.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const FILE = new URL('../supabase/bookcases.json', import.meta.url);
const COLUMNS = ['id', 'name', 'name_he', 'address', 'address_he', 'area', 'area_he', 'city', 'city_he', 'lat', 'lng', 'about', 'hours', 'website', 'photo', 'photo_credit', 'photo_page', 'source'];
const AGENT = { 'user-agent': 'bookcase-map-import/1.0' };

if (process.argv.includes('--sql')) {
  const { bookcases } = JSON.parse(readFileSync(FILE, 'utf8'));
  // Far fewer than before is a failed download, not bookcases that vanished.
  if (bookcases.length < 50) throw new Error(`Only ${bookcases.length} bookcases in the file`);
  const json = JSON.stringify(bookcases).replaceAll('$bookcases$', '');
  const updates = COLUMNS.filter((c) => c !== 'id').map((c) => `${c} = excluded.${c}`).join(', ');
  console.log(`with rows as (select * from jsonb_populate_recordset(null::public.bookcases, $bookcases$${json}$bookcases$::jsonb)),
missing as (update public.bookcases set gone = true where source = 'osm' and id not in (select id from rows))
insert into public.bookcases (${COLUMNS.join(', ')}) select ${COLUMNS.join(', ')} from rows
on conflict (id) do update set ${updates}, gone = false;`);
  process.exit();
}

// 1473946 is Israel on OpenStreetMap. This server is open to any project; the main one, overpass-api.de, isn't meant for websites.
async function overpass(query, tries = 4) {
  // Kept for a day, so running this again doesn't ask the server again.
  const saved = join(tmpdir(), `bookcases-${createHash('sha1').update(query).digest('hex').slice(0, 12)}.json`);
  if (existsSync(saved) && Date.now() - statSync(saved).mtimeMs < 864e5) return JSON.parse(readFileSync(saved, 'utf8'));
  const res = await fetch('https://overpass.private.coffee/api/interpreter', { method: 'POST', headers: AGENT, body: new URLSearchParams({ data: `[out:json][timeout:170];area(3601473946)->.il;${query}` }) });
  if ([429, 504].includes(res.status) && tries > 1) { // busy
    await new Promise((done) => setTimeout(done, 15000));
    return overpass(query, tries - 1);
  }
  if (!res.ok) throw new Error(`Overpass answered ${res.status}`);
  const data = await res.json();
  if (data.remark) throw new Error(data.remark);
  writeFileSync(saved, JSON.stringify(data.elements));
  return data.elements;
}

const cases = await overpass('nwr["amenity"="public_bookcase"](area.il);out center tags;');
const at = (e) => ({ lat: e.lat ?? e.center.lat, lng: e.lon ?? e.center.lon });
console.error(`${cases.length} bookcases`);
const ids = (type) => cases.filter((e) => e.type === type).map((e) => e.id).join(',') || 0;
// The town around each bookcase, in the same order. The count after each one says where it ends.
const towns = [];
let town;
for (const e of await overpass(cases.map((c) => `is_in(${at(c).lat},${at(c).lng});area._["boundary"="administrative"]["admin_level"="8"];out tags;out count;`).join(''))) {
  if (e.type === 'count') { towns.push(town); town = undefined; } else town ||= e.tags;
}
const areas = await overpass('node["place"~"^(suburb|neighbourhood|quarter|village|town|city|hamlet)$"]["name"](area.il);out;');
const streets = await overpass(`(node(id:${ids('node')});way(id:${ids('way')}););way(around:70)["highway"]["name"];out geom;`);

// Meters on a flat map, which is close enough over a few kilometers.
const flat = (p, o) => ({ x: (p.lng - o.lng) * 111320 * Math.cos((o.lat * Math.PI) / 180), y: (p.lat - o.lat) * 110574 });
function toSegment(o, a, b) {
  const p = flat(a, o);
  const q = flat(b, o);
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const k = Math.max(0, Math.min(1, -(p.x * dx + p.y * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x + k * dx, p.y + k * dy);
}
const point = (g) => ({ lat: g.lat, lng: g.lon });
function nearestStreet(o) {
  let best = null;
  for (const s of streets) {
    for (let i = 1; i < s.geometry.length; i++) {
      const d = toSegment(o, point(s.geometry[i - 1]), point(s.geometry[i]));
      if (d < 70 && (!best || d < best.d)) best = { d, tags: s.tags };
    }
  }
  return best?.tags;
}
const PLACE_REACH = { neighbourhood: 700, quarter: 1000, suburb: 1000 };
function nearestArea(o, kinds, reach) {
  let best = null;
  for (const a of areas) {
    const kind = a.tags.place;
    if (!kinds.includes(kind)) continue;
    const p = flat(at(a), o);
    const d = Math.hypot(p.x, p.y);
    if (d < (reach || PLACE_REACH[kind]) && (!best || d < best.d)) best = { d, tags: a.tags };
  }
  return best?.tags;
}

const HEBREW = /[\u0590-\u05ff]/;
// -> [the English or only version, the Hebrew when it's a different one]
function twoNames(tags, key = 'name') {
  const plain = tags?.[key] || '';
  const he = tags?.[`${key}:he`] || (HEBREW.test(plain) ? plain : undefined);
  const en = tags?.[`${key}:en`] || (plain && !HEBREW.test(plain) ? plain : undefined);
  return en ? [en, he] : [he, undefined];
}

// Commons refuses when it's asked too much. Then the photo from last time stays.
const before = existsSync(FILE) ? new Map(JSON.parse(readFileSync(FILE, 'utf8')).bookcases.map((b) => [b.id, b])) : new Map();
async function commons(id, tags) {
  const file = [tags.wikimedia_commons, tags.image].map((v) => decodeURIComponent(v || '').match(/File:([^|?#]+)/)?.[1]).find(Boolean);
  if (!file) return {};
  const url = `https://commons.wikimedia.org/w/api.php?${new URLSearchParams({ action: 'query', format: 'json', prop: 'imageinfo', iiprop: 'url|user|extmetadata', iiurlwidth: '800', titles: `File:${file}` })}`;
  const res = await fetch(url, { headers: AGENT });
  if (!res.ok) {
    console.error(`Commons answered ${res.status} for ${id}: ${file}`);
    const { photo, photo_page, photo_credit } = before.get(id) || {};
    return { photo, photo_page, photo_credit };
  }
  const info = Object.values((await res.json()).query.pages)[0].imageinfo?.[0];
  if (!info) return {};
  const text = (k) => (info.extmetadata[k]?.value || '').replace(/<[^>]*>/g, '').trim();
  return { photo: info.thumburl, photo_page: info.descriptionurl, photo_credit: [/^(me|own work)?$/i.test(text('Artist')) ? info.user : text('Artist'), text('LicenseShortName')].filter(Boolean).join(', ') };
}

const bookcases = [];
for (const [i, e] of cases.entries()) {
  const { tags } = e;
  // Not for everyone, or out of use.
  if (['private', 'no'].includes(tags.access) || tags.disused === 'yes') continue;
  const o = at(e);
  const [name, name_he] = twoNames(tags);
  const [area, area_he] = twoNames(nearestArea(o, ['neighbourhood', 'quarter', 'suburb']));
  // A regional council covers dozens of villages, so the nearest one says more.
  const near = () => nearestArea(o, ['village', 'town', 'city', 'hamlet'], 3000);
  const [cityEn, city_he] = twoNames(/מועצה אזורית/.test(towns[i]?.['name:he'] || towns[i]?.name) ? near() || towns[i] : towns[i] || near());
  const city = cityEn?.replace('Tel-Aviv', 'Tel Aviv');
  let [address, address_he] = twoNames(tags, 'addr:street');
  const number = address && tags['addr:housenumber'];
  if (!address) [address, address_he] = twoNames(nearestStreet(o));
  if (number) {
    address = `${address} ${number}`;
    if (address_he) address_he = `${address_he} ${number}`;
  }
  bookcases.push({
    id: `${e.type[0]}${e.id}`, name, name_he, address, address_he, area, area_he, city, city_he,
    lat: Number(o.lat.toFixed(6)), lng: Number(o.lng.toFixed(6)),
    about: tags.description, hours: tags.opening_hours, website: tags.website || tags['contact:website'],
    ...(await commons(`${e.type[0]}${e.id}`, tags)), source: 'osm',
  });
}
bookcases.sort((a, b) => (a.id < b.id ? -1 : 1));
writeFileSync(FILE, `${JSON.stringify({
  license: 'Open Database License (ODbL) 1.0, https://opendatacommons.org/licenses/odbl/1-0/',
  attribution: '© OpenStreetMap contributors, https://www.openstreetmap.org/copyright',
  bookcases,
}, null, 1)}\n`);
console.error(`${bookcases.length} written, ${bookcases.filter((b) => b.photo).length} with a photo`);
