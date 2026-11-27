// Source for content/phonics/*.json (T-01). Run: npm run phonics
// Order follows the common UK/US synthetic phonics sequence (s a t p i n first); the parent can reorder groups.
import type { Deck, Item } from '../src/learning/types';
import { segment, taughtThrough, type PhonicsData, type Sound, type SoundGroup } from '../src/learning/phonics';

export const SOUNDS: Sound[] = [
  { id: 's', tip: 'A long snake hiss: "sssss". Not "suh".', example: 'sun' },
  { id: 'a', tip: 'Short a as in "ant": "a".', example: 'ant' },
  { id: 't', tip: 'A quick tongue tap, no voice: "t". Not "tuh".', example: 'tap' },
  { id: 'p', tip: 'A little puff of air: "p". Not "puh".', example: 'pin' },
  { id: 'i', tip: 'Short i as in "insect": "i".', example: 'ink' },
  { id: 'n', tip: 'Hum through your nose: "nnnn".', example: 'net' },
  { id: 'm', tip: 'Lips closed, hum: "mmmm". Not "muh".', example: 'map' },
  { id: 'd', tip: 'A soft tap: "d", keep it short.', example: 'dog' },
  { id: 'g', tip: 'From the back of the throat: "g", short.', example: 'gas' },
  { id: 'o', tip: 'Short o as in "octopus": "o".', example: 'on' },
  { id: 'k', tip: 'A click with no voice: "k". Used for c, k and ck.', example: 'cat' },
  { id: 'e', tip: 'Short e as in "egg": "e".', example: 'egg' },
  { id: 'u', tip: 'Short u as in "up": "u".', example: 'up' },
  { id: 'r', tip: 'A growl: "rrrr". Not "ruh".', example: 'red' },
  { id: 'h', tip: 'Just a breath out: "h".', example: 'hat' },
  { id: 'b', tip: 'Lips pop: "b", short.', example: 'bat' },
  { id: 'f', tip: 'Teeth on lip, blow: "ffff". Used for f and ff.', example: 'fan' },
  { id: 'l', tip: 'Tongue up, sing: "llll". Used for l and ll.', example: 'leg' },
  { id: 'j', tip: 'A short "j", like the start of "jam".', example: 'jam' },
  { id: 'v', tip: 'Teeth on lip, buzz: "vvvv".', example: 'van' },
  { id: 'w', tip: 'Round lips: "w", short.', example: 'web' },
  { id: 'x', tip: 'Two sounds together: "ks".', example: 'box' },
  { id: 'y', tip: 'A short "y", like the start of "yes".', example: 'yes' },
  { id: 'z', tip: 'A bee buzz: "zzzz". Used for z and zz.', example: 'zip' },
  { id: 'qu', tip: 'Two sounds together: "kw".', example: 'quiz' },
  { id: 'sh', tip: 'Finger on lips: "shhhh".', example: 'ship' },
  { id: 'ch', tip: 'A sneeze: "ch".', example: 'chip' },
  { id: 'th', tip: 'Tongue between teeth: "thhh".', example: 'three' },
  { id: 'ng', tip: 'The end of "sing": "ng" through the nose.', example: 'ring' },
  { id: 'ee', tip: 'A long "ee" as in "bee".', example: 'bee' },
  { id: 'oo', tip: 'A long "oo" as in "moon" (book has a shorter one; one clip is fine).', example: 'moon' },
  { id: 'ai', tip: 'A long "ai" as in "rain".', example: 'rain' },
];

const g = (spelling: string, sound = spelling) => ({ g: spelling, sound });

export const GROUPS: SoundGroup[] = [
  { id: 'satpin', title: 's a t p i n', graphemes: ['s', 'a', 't', 'p', 'i', 'n'].map((x) => g(x)) },
  { id: 'mdgock', title: 'm d g o c k', graphemes: [g('m'), g('d'), g('g'), g('o'), g('c', 'k'), g('k')] },
  { id: 'eurhb', title: 'e u r h b', graphemes: ['e', 'u', 'r', 'h', 'b'].map((x) => g(x)) },
  { id: 'fljvw', title: 'f l j v w', graphemes: [g('f'), g('l'), g('j'), g('v'), g('w'), g('ff', 'f'), g('ll', 'l'), g('ss', 's')] },
  { id: 'xyzqu', title: 'x y z qu', graphemes: [g('x'), g('y'), g('z'), g('qu'), g('zz', 'z')] },
  { id: 'ck-sh-ch-th', title: 'ck sh ch th', graphemes: [g('ck', 'k'), g('sh'), g('ch'), g('th')] },
  { id: 'ng-ee-oo-ai', title: 'ng ee oo ai', graphemes: [g('ng'), g('ee'), g('oo'), g('ai')] },
];

/** Decodable, picturable words per group, as word: emoji. Every picture is different, so picture choices are fair. */
export const WORDS: Record<string, Record<string, string>> = {
  satpin: { pin: '📌', pan: '🍳', tap: '🚰', nap: '😴', ant: '🐜', sip: '🥤', spin: '🌀', pants: '👖', sit: '🪑', tin: '🥫' },
  mdgock: { map: '🗺️', mop: '🧹', dog: '🐕', cat: '🐈', cap: '🧢', pig: '🐖', dig: '⛏️', pot: '🍲', kid: '🧒', mad: '😠', dad: '👨', sad: '😢', gas: '⛽', pond: '🏞️', camp: '⛺' },
  eurhb: {
    bed: '🛏️', hen: '🐔', sun: '☀️', bus: '🚌', cup: '☕', hut: '🛖', red: '🟥', run: '🏃', hug: '🤗', bat: '🦇', hat: '🎩',
    bug: '🐛', nut: '🥜', net: '🥅', pen: '🖊️', ten: '🔟', rat: '🐀', drum: '🥁', crab: '🦀', hand: '✋', nest: '🪺',
  },
  fljvw: {
    fan: '🪭', leg: '🦵', log: '🪵', lip: '👄', jam: '🍯', jet: '✈️', jug: '🫗', van: '🚐', web: '🕸️', flag: '🏳️', frog: '🐸',
    lamp: '💡', jump: '🦘', milk: '🥛', doll: '🪆', bell: '🔔', kiss: '💋', gift: '🎁', golf: '⛳', swim: '🏊', lemon: '🍋', salad: '🥗',
  },
  xyzqu: { fox: '🦊', box: '📦', six: '6️⃣', ox: '🐂', zip: '🤐', quiz: '❓', yum: '😋', fizz: '🫧', yes: '✅', mix: '🥣', jazz: '🎷' },
  'ck-sh-ch-th': {
    ship: '🚢', fish: '🐟', shop: '🏪', chip: '🍟', chick: '🐥', duck: '🦆', sock: '🧦', rock: '🪨', clock: '🕰️', lunch: '🍱',
    brush: '🪥', shell: '🐚', truck: '🚚', cash: '💵', trash: '🗑️', dish: '🍽️', bath: '🛁',
  },
  'ng-ee-oo-ai': {
    tree: '🌳', bee: '🐝', feet: '🦶', moon: '🌙', boot: '👢', book: '📖', ring: '💍', king: '🤴', sing: '🎤', rain: '🌧️', snail: '🐌',
    sheep: '🐑', queen: '👸', spoon: '🥄', three: '3️⃣', teeth: '🦷', chain: '⛓️', paint: '🎨', train: '🚆', seed: '🌱', nail: '💅',
  },
};

/** Tricky words: parts marked odd do not follow the sounds taught so far. Introduced a couple at a time with a group. */
export const TRICKY: Record<string, [string, boolean][][]> = {
  mdgock: [
    [['I', true]],
    [['t', false], ['o', true]],
    [['n', false], ['o', true]],
    [['g', false], ['o', true]],
  ],
  eurhb: [
    [['th', true], ['e', true]],
    [['h', false], ['e', true]],
    [['m', false], ['e', true]],
    [['b', false], ['e', true]],
  ],
  fljvw: [
    [['w', false], ['e', true]],
    [['w', false], ['a', true], ['s', true]],
    [['o', false], ['f', true]],
  ],
  xyzqu: [
    [['y', false], ['ou', true]],
    [['m', false], ['y', true]],
    [['a', true], ['ll', false]],
  ],
  'ck-sh-ch-th': [
    [['sh', false], ['e', true]],
    [['th', false], ['ey', true]],
    [['s', false], ['ai', true], ['d', false]],
    [['a', true], ['r', true], ['e', true]],
  ],
  // The most common irregular words in early books, so "sight words" are taught the phonics way: sound the regular
  // letters, learn the odd part by heart.
  'ng-ee-oo-ai': [
    [['d', false], ['o', true]],
    [['c', false], ['o', true], ['m', false], ['e', true]],
    [['s', false], ['o', true], ['m', false], ['e', true]],
    [['one', true]],
    [['o', true], ['n', false], ['ce', true]],
    [['t', false], ['wo', true]],
    [['w', false], ['ere', true]],
    [['th', false], ['ere', true]],
    [['wh', true], ['ere', true]],
    [['wh', true], ['a', true], ['t', false]],
    [['wh', true], ['o', true]],
    [['h', false], ['a', false], ['v', false], ['e', true]],
    [['g', false], ['i', false], ['v', false], ['e', true]],
    [['l', false], ['i', false], ['v', false], ['e', true]],
    [['l', false], ['o', true], ['v', false], ['e', true]],
    [['y', false], ['our', true]],
    [['p', false], ['u', true], ['t', false]],
    [['p', false], ['u', true], ['sh', false]],
    [['p', false], ['u', true], ['ll', false]],
    [['f', false], ['u', true], ['ll', false]],
    [['c', false], ['oul', true], ['d', false]],
    [['w', false], ['oul', true], ['d', false]],
    [['sh', false], ['oul', true], ['d', false]],
    [['w', false], ['a', true], ['n', false], ['t', false]],
    [['m', false], ['a', true], ['n', false], ['y', true]],
    [['a', true], ['n', false], ['y', true]],
    [['s', false], ['ay', true], ['s', true]],
    [['d', false], ['oe', true], ['s', true]],
    [['f', false], ['r', false], ['ie', true], ['n', false], ['d', false]],
    [['l', false], ['i', false], ['ttle', true]],
    [['p', false], ['eo', true], ['p', false], ['le', true]],
    [['w', false], ['a', true], ['t', false], ['er', true]],
    [['b', false], ['e', true], ['c', false], ['au', true], ['se', true]],
    [['th', false], ['eir', true]],
    [['o', true], ['th', false], ['er', true]],
  ],
};

export function buildPhonics(): { data: PhonicsData; pictures: Record<string, string>; letters: Deck; words: Deck; tricky: Deck } {
  const groupIds = GROUPS.map((x) => x.id);
  const letters: Item[] = GROUPS.flatMap((grp) =>
    grp.graphemes.map((x) => ({ id: `l-${x.g}`, prompt: x.g, answer: x.g, group: grp.id, model: { kind: 'grapheme', sound: x.sound } })),
  );
  const pictures: Record<string, string> = {};
  const words: Item[] = [];
  GROUPS.forEach((grp, gi) => {
    for (const [word, emoji] of Object.entries(WORDS[grp.id] ?? {})) {
      const parts = segment(word, taughtThrough(GROUPS, gi));
      if (!parts) throw new Error(`"${word}" does not decode with the sounds up to ${grp.id}`);
      pictures[word] = emoji;
      words.push({ id: `w-${word}`, prompt: word, answer: word, group: grp.id, model: { kind: 'word', parts, picture: word } });
    }
  });
  const tricky: Item[] = Object.entries(TRICKY).flatMap(([group, list]) =>
    list.map((parts) => {
      const word = parts.map(([t]) => t).join('');
      return { id: `t-${word.toLowerCase()}`, prompt: word, answer: word, group, model: { kind: 'tricky', parts: parts.map(([text, odd]) => ({ text, odd })) } };
    }),
  );
  const trickyGroups = groupIds.filter((id) => TRICKY[id]);
  return {
    data: { sounds: SOUNDS, groups: GROUPS },
    pictures,
    letters: { id: 'letters', title: 'Letter sounds', groups: groupIds, items: letters },
    words: { id: 'words', title: 'Decodable words', groups: groupIds, items: words },
    tricky: { id: 'tricky', title: 'Tricky words', groups: trickyGroups, items: tricky },
  };
}
