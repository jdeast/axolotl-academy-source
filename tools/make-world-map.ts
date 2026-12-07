/// <reference types="node" />
// Builds Map Explorer's offline map and deck from Natural Earth country shapes (public domain), as packaged in
// world-atlas (ISC, see THIRD_PARTY_NOTICES.md):
//   npm pack world-atlas@2.0.2 && tar xzf world-atlas-2.0.2.tgz
//   npm run world-map -- package/countries-50m.json
// Writes content/map-explorer/world.json (shapes in the Equal Earth projection, simplified) and deck.json.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { assertDeck } from '../src/learning/deck';
import type { Deck, Item } from '../src/learning/types';
import { MAP_H, MAP_W, project } from '../src/modules/map-explorer/logic';

type Pt = [number, number];

const CONTINENTS: Record<string, string> = {
  'north-america':
    'United States of America|Canada|Mexico|Greenland|Guatemala|Belize|Honduras|El Salvador|Nicaragua|Costa Rica|Panama|Cuba|Jamaica|Haiti|Dominican Rep.|Puerto Rico|Bahamas|Bermuda|Cayman Is.|Turks and Caicos Is.|U.S. Virgin Is.|British Virgin Is.|Anguilla|Antigua and Barb.|St. Kitts and Nevis|Montserrat|Dominica|Saint Lucia|St. Vin. and Gren.|Grenada|Barbados|Trinidad and Tobago|Aruba|Curaçao|St-Martin|St-Barthélemy|Sint Maarten|St. Pierre and Miquelon',
  'south-america': 'Brazil|Argentina|Chile|Peru|Colombia|Venezuela|Bolivia|Ecuador|Uruguay|Paraguay|Guyana|Suriname|Falkland Is.|S. Geo. and the Is.',
  europe:
    'United Kingdom|Ireland|France|Spain|Portugal|Italy|Germany|Netherlands|Belgium|Luxembourg|Switzerland|Austria|Liechtenstein|Monaco|Andorra|San Marino|Vatican|Malta|Denmark|Norway|Sweden|Finland|Iceland|Faeroe Is.|Åland|Estonia|Latvia|Lithuania|Poland|Czechia|Slovakia|Hungary|Slovenia|Croatia|Bosnia and Herz.|Serbia|Montenegro|Kosovo|Albania|Macedonia|Greece|Bulgaria|Romania|Moldova|Ukraine|Belarus|Jersey|Guernsey|Isle of Man|Russia|Cyprus|N. Cyprus',
  asia:
    'China|India|Japan|Mongolia|North Korea|South Korea|Taiwan|Hong Kong|Macao|Vietnam|Laos|Cambodia|Thailand|Myanmar|Malaysia|Singapore|Brunei|Indonesia|Philippines|Timor-Leste|Bangladesh|Bhutan|Nepal|Sri Lanka|Maldives|Pakistan|Afghanistan|Iran|Iraq|Syria|Lebanon|Israel|Palestine|Jordan|Saudi Arabia|Yemen|Oman|United Arab Emirates|Qatar|Bahrain|Kuwait|Turkey|Georgia|Armenia|Azerbaijan|Kazakhstan|Uzbekistan|Turkmenistan|Kyrgyzstan|Tajikistan|Siachen Glacier|Br. Indian Ocean Ter.|Indian Ocean Ter.|Russia|Cyprus|N. Cyprus',
  africa:
    "Egypt|Libya|Tunisia|Algeria|Morocco|W. Sahara|Mauritania|Mali|Niger|Chad|Sudan|S. Sudan|Eritrea|Ethiopia|Djibouti|Somalia|Somaliland|Kenya|Uganda|Rwanda|Burundi|Tanzania|Dem. Rep. Congo|Congo|Gabon|Eq. Guinea|Cameroon|Central African Rep.|Nigeria|Benin|Togo|Ghana|Côte d'Ivoire|Burkina Faso|Liberia|Sierra Leone|Guinea|Guinea-Bissau|Senegal|Gambia|Cabo Verde|São Tomé and Principe|Angola|Zambia|Malawi|Mozambique|Zimbabwe|Botswana|Namibia|South Africa|Lesotho|eSwatini|Madagascar|Comoros|Mauritius|Seychelles|Saint Helena",
  oceania:
    'Australia|New Zealand|Papua New Guinea|Fiji|Solomon Is.|Vanuatu|New Caledonia|Samoa|American Samoa|Tonga|Kiribati|Micronesia|Marshall Is.|N. Mariana Is.|Guam|Palau|Nauru|Niue|Cook Is.|Fr. Polynesia|Pitcairn Is.|Wallis and Futuna Is.|Norfolk Island|Ashmore and Cartier Is.',
  antarctica: 'Antarctica|Fr. S. Antarctic Lands|Heard I. and McDonald Is.',
};

const CONTINENT_NAMES: Record<string, string> = {
  'north-america': 'North America',
  'south-america': 'South America',
  europe: 'Europe',
  asia: 'Asia',
  africa: 'Africa',
  oceania: 'Australia and Oceania',
  antarctica: 'Antarctica',
};

/** Ocean labels at [lon, lat]. */
const OCEANS: [string, string, number, number][] = [
  ['pacific', 'Pacific Ocean', -140, -8],
  ['atlantic', 'Atlantic Ocean', -35, 22],
  ['indian', 'Indian Ocean', 78, -22],
  ['arctic', 'Arctic Ocean', 40, 79],
  ['southern', 'Southern Ocean', 30, -63],
];

/** Shown names (and, after a bar, spoken names) where Natural Earth abbreviates or English adds "the". */
const NAMES: Record<string, string> = {
  'United States of America': 'United States|the United States',
  'Dem. Rep. Congo': 'DR Congo|the Democratic Republic of the Congo',
  'United Kingdom': 'United Kingdom|the United Kingdom',
  Netherlands: 'Netherlands|the Netherlands',
  Philippines: 'Philippines|the Philippines',
  'Dominican Rep.': 'Dominican Republic|the Dominican Republic',
  'Central African Rep.': 'Central African Republic|the Central African Republic',
  'Bosnia and Herz.': 'Bosnia and Herzegovina',
  'Antigua and Barb.': 'Antigua and Barbuda',
  'Eq. Guinea': 'Equatorial Guinea',
  'S. Sudan': 'South Sudan',
  'W. Sahara': 'Western Sahara',
  'Solomon Is.': 'Solomon Islands|the Solomon Islands',
  'Falkland Is.': 'Falkland Islands|the Falkland Islands',
};

/** Countries to learn, per continent, roughly most familiar first (the planner introduces them in this order). */
const LEARN: Record<string, string[]> = {
  'north-america': ['United States of America', 'Canada', 'Mexico', 'Greenland', 'Cuba', 'Panama', 'Guatemala', 'Costa Rica', 'Jamaica', 'Honduras'],
  'south-america': ['Brazil', 'Argentina', 'Chile', 'Peru', 'Colombia', 'Venezuela', 'Bolivia', 'Ecuador', 'Uruguay', 'Paraguay'],
  europe: ['United Kingdom', 'France', 'Spain', 'Italy', 'Germany', 'Ireland', 'Norway', 'Sweden', 'Iceland', 'Portugal', 'Greece', 'Poland', 'Ukraine', 'Finland', 'Netherlands', 'Switzerland'],
  africa: ['Egypt', 'South Africa', 'Madagascar', 'Kenya', 'Nigeria', 'Morocco', 'Ethiopia', 'Algeria', 'Dem. Rep. Congo', 'Tanzania', 'Ghana', 'Somalia'],
  asia: ['China', 'India', 'Japan', 'Russia', 'Saudi Arabia', 'Indonesia', 'Mongolia', 'Thailand', 'Vietnam', 'Philippines', 'South Korea', 'Pakistan', 'Iran', 'Turkey', 'Kazakhstan', 'Nepal'],
  oceania: ['Australia', 'New Zealand', 'Papua New Guinea', 'Fiji'],
};

const slug = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** Douglas-Peucker. A closed ring is split at its farthest point first, so its two ends are not one point. */
function simplify(pts: Pt[], tol: number): Pt[] {
  if (pts.length < 4) return pts;
  const [fx, fy] = pts[0];
  const [lx, ly] = pts[pts.length - 1];
  if (fx === lx && fy === ly) {
    let far = 1;
    for (let i = 1; i < pts.length - 1; i++) if (Math.hypot(pts[i][0] - fx, pts[i][1] - fy) > Math.hypot(pts[far][0] - fx, pts[far][1] - fy)) far = i;
    return [...simplifyOpen(pts.slice(0, far + 1), tol), ...simplifyOpen(pts.slice(far), tol).slice(1)];
  }
  return simplifyOpen(pts, tol);
}

function simplifyOpen(pts: Pt[], tol: number): Pt[] {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    const [ax, ay] = pts[a];
    const [bx, by] = pts[b];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    let best = -1;
    let bestD = tol;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((bx - ax) * (ay - pts[i][1]) - (ax - pts[i][0]) * (by - ay)) / len;
      if (d > bestD) {
        bestD = d;
        best = i;
      }
    }
    if (best >= 0) {
      keep[best] = 1;
      stack.push([a, best], [best, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

const area = (r: Pt[]) => Math.abs(r.reduce((s, [x, y], i) => s + x * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * y, 0)) / 2;

function ringPath(r: Pt[]): string {
  const q = r.map(([x, y]) => [Math.round(x), Math.round(y)] as Pt).filter((p, i, a) => i === 0 || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1]);
  if (q.length < 3) return '';
  let s = `M${q[0][0]} ${q[0][1]}l`;
  for (let i = 1; i < q.length; i++) s += `${i > 1 ? ' ' : ''}${q[i][0] - q[i - 1][0]} ${q[i][1] - q[i - 1][1]}`;
  return s + 'z';
}

interface Topo {
  transform: { scale: Pt; translate: Pt };
  arcs: Pt[][];
  objects: { countries: { geometries: { type: string; arcs: number[][] | number[][][]; properties: { name: string } }[] } };
}

const src = process.argv[2];
if (!src) {
  console.error('usage: npm run world-map -- <countries-50m.json>');
  process.exit(1);
}
const topo = JSON.parse(readFileSync(src, 'utf8')) as Topo;
const { scale, translate } = topo.transform;
const arcs: Pt[][] = topo.arcs.map((arc) => {
  let x = 0;
  let y = 0;
  return arc.map(([dx, dy]) => {
    x += dx;
    y += dy;
    return [x * scale[0] + translate[0], y * scale[1] + translate[1]] as Pt;
  });
});
/**
 * A ring in longitude and latitude, projected. One that crosses the 180° line is unwrapped eastward first, except
 * Antarctica's, which goes all the way round.
 */
const ring = (ids: number[], unwrap: boolean): Pt[] => {
  const out: Pt[] = [];
  for (const id of ids) {
    const a = id < 0 ? [...arcs[~id]].reverse() : arcs[id];
    out.push(...(out.length ? a.slice(1) : a));
  }
  const crosses = unwrap && out.some((p, i) => i > 0 && Math.abs(p[0] - out[i - 1][0]) > 180);
  return out.map(([lon, lat]) => project(crosses && lon < 0 ? lon + 360 : lon, lat));
};

const continentsOf = (name: string) => Object.keys(CONTINENTS).filter((c) => CONTINENTS[c].split('|').includes(name));
const countries: { key: string; name: string; say: string; continents: string[]; d: string; main: Pt[] }[] = [];
for (const g of topo.objects.countries.geometries) {
  const nm = g.properties.name;
  const continents = continentsOf(nm);
  if (!continents.length) throw new Error(`no continent for ${nm}`);
  const polys = (g.type === 'Polygon' ? [g.arcs] : g.arcs) as number[][][];
  const rings = polys.flatMap((p) => p.map((r) => ring(r, nm !== 'Antarctica'))).map((r) => simplify(r, 0.8));
  const main = rings.reduce((a, b) => (area(b) > area(a) ? b : a));
  const d = rings
    .filter((r) => r === main || area(r) > 1.5)
    .map(ringPath)
    .join('');
  const [shown, spoken] = (NAMES[nm] ?? nm).split('|');
  countries.push({ key: slug(nm), name: shown, say: spoken ?? shown, continents, d, main });
}
const byName = new Map(topo.objects.countries.geometries.map((g, i) => [g.properties.name, countries[i]]));

function box(pts: Pt[]): [number, number, number, number] {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const pad = Math.max(x1 - x0, y1 - y0) * 0.08;
  return [Math.round(x0 - pad), Math.round(y0 - pad), Math.round(x1 - x0 + 2 * pad), Math.round(y1 - y0 + 2 * pad)];
}
const regions: Record<string, [number, number, number, number]> = { world: [0, 0, MAP_W, MAP_H] };
for (const [c, names] of Object.entries(LEARN))
  regions[c] = box(names.filter((n) => !(c === 'europe' && n === 'Russia')).flatMap((n) => byName.get(n)!.main));

const world = {
  w: MAP_W,
  h: MAP_H,
  continents: CONTINENT_NAMES,
  oceans: OCEANS.map(([key, name, lon, lat]) => {
    const [x, y] = project(lon, lat);
    return { key, name, x: Math.round(x), y: Math.round(y) };
  }),
  regions,
  countries: countries.map(({ key, name, continents, d }) => ({ key, name, continents, d })),
};

const items: Item[] = [];
for (const [key, name] of Object.entries(CONTINENT_NAMES))
  items.push({ id: `continent-${key}`, prompt: name, answer: key, group: 'continents', hint: hintFor('continent', key), model: { kind: 'map', type: 'continent', key, region: 'world', say: `Find ${name}.` } });
for (const [key, name] of OCEANS)
  items.push({ id: `ocean-${key}`, prompt: name, answer: `ocean:${key}`, group: 'oceans', hint: hintFor('ocean', key), model: { kind: 'map', type: 'ocean', key, region: 'world', say: `Find the ${name}.` } });
for (const [c, names] of Object.entries(LEARN))
  for (const n of names) {
    const k = byName.get(n);
    if (!k) throw new Error(`unknown country ${n}`);
    items.push({ id: `country-${k.key}`, prompt: k.name, answer: k.key, group: c, hint: `${k.name} is in ${CONTINENT_NAMES[c]}.`, model: { kind: 'map', type: 'country', key: k.key, region: c, say: `Find ${k.say}.` } });
  }
/** Youngest age each group suits (learning/placement.ts). */
const MAP_AGES: Record<string, number> = { continents: 6, oceans: 6, 'north-america': 7, europe: 8, 'south-america': 8, oceania: 8, africa: 9, asia: 9 };
const deck: Deck = { id: 'map-explorer', title: 'Map Explorer', groups: ['continents', 'oceans', ...Object.keys(LEARN)], groupAges: MAP_AGES, items, recallMs: 5000 };
assertDeck(deck);

function hintFor(type: string, key: string): string {
  const h: Record<string, string> = {
    'north-america': 'North America is at the top left, with Canada, the United States, and Mexico.',
    'south-america': 'South America is below North America, joined by a thin strip of land.',
    europe: 'Europe is at the top, just above Africa.',
    asia: 'Asia is the biggest continent, at the top right.',
    africa: 'Africa is in the middle, below Europe.',
    oceania: 'Australia is at the bottom right, with the islands around it.',
    antarctica: 'Antarctica is the icy land at the very bottom.',
    pacific: 'The Pacific is the biggest ocean, between Asia and the Americas.',
    atlantic: 'The Atlantic is between the Americas and Europe and Africa.',
    indian: 'The Indian Ocean is below India, between Africa and Australia.',
    arctic: 'The Arctic Ocean is at the very top, around the North Pole.',
    southern: 'The Southern Ocean goes all the way round Antarctica.',
  };
  return h[key] ?? `${type} ${key}`;
}

const out = new URL('../content/map-explorer/', import.meta.url);
mkdirSync(out, { recursive: true });
writeFileSync(new URL('world.json', out), JSON.stringify(world) + '\n');
writeFileSync(new URL('deck.json', out), JSON.stringify(deck, null, 1) + '\n');
console.log(`content/map-explorer/world.json  ${countries.length} countries, ${(JSON.stringify(world).length / 1024).toFixed(0)} KB`);
console.log(`content/map-explorer/deck.json  ${items.length} items`);
