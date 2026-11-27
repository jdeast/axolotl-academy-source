// Source for the decodable readers (R-04, T-04). Run: npm run decodables
// Original CC0 text. Every word decodes with the sounds taught up to the book's group, except the listed tricky words,
// which are taught in Sound Shore at or before that group (tools/decodables.test.ts checks both).

export interface DecodablePage {
  text: string;
  scene: 'pond' | 'sand' | 'home' | 'shop';
  props: string[];
}

export interface Decodable {
  id: string;
  title: string;
  group: string;
  tricky: string[];
  pages: DecodablePage[];
}

export const DECODABLES: Decodable[] = [
  {
    id: 'decodable-1-pip-sits',
    title: 'Pip Sits',
    group: 'satpin',
    tricky: [],
    pages: [
      { text: 'Pip sits.', scene: 'pond', props: [] },
      { text: 'Pip sits in a tin.', scene: 'pond', props: ['🥫'] },
      { text: 'Pip taps a tin. Tap, tap, tap!', scene: 'pond', props: ['🥫'] },
      { text: 'An ant!', scene: 'sand', props: ['🐜'] },
      { text: 'An ant sits in a pan.', scene: 'sand', props: ['🐜', '🍳'] },
      { text: 'Pip spins. Spin, spin, spin!', scene: 'pond', props: ['🌀'] },
      { text: 'Pip naps.', scene: 'pond', props: ['😴'] },
    ],
  },
  {
    id: 'decodable-2-pip-and-a-dog',
    title: 'Pip and a Dog',
    group: 'mdgock',
    tricky: ['I', 'no', 'go', 'to'],
    pages: [
      { text: 'Pip and a dog sit on a mat.', scene: 'home', props: ['🐕'] },
      { text: 'A dog digs.', scene: 'sand', props: ['🐕', '⛏️'] },
      { text: 'Pip digs and digs. Pip can not dig a pit.', scene: 'sand', props: ['⛏️'] },
      { text: 'I can dig! I dig a pit.', scene: 'sand', props: ['🐕', '🕳️'] },
      { text: 'A cat taps on a pot.', scene: 'home', props: ['🐈', '🍲'] },
      { text: 'No, dog, no! Go to a mat.', scene: 'home', props: ['🐕', '🐈'] },
      { text: 'Pip and a dog nap on a mat.', scene: 'home', props: ['🐕', '😴'] },
    ],
  },
  {
    id: 'decodable-3-the-red-hen',
    title: 'The Red Hen',
    group: 'eurhb',
    tricky: ['the', 'I', 'to'],
    pages: [
      { text: 'A red hen sat in a hut.', scene: 'sand', props: ['🐔', '🛖'] },
      { text: 'The hen had a big bun.', scene: 'sand', props: ['🐔', '🥯'] },
      { text: 'Pip ran up to the hut.', scene: 'sand', props: ['🛖'] },
      { text: 'Can I get a bit, hen?', scene: 'sand', props: ['🐔', '🥯'] },
      { text: 'The hen got up. The hen ran and ran!', scene: 'sand', props: ['🐔', '💨'] },
      { text: 'Pip and the hen had the bun in the sun.', scene: 'pond', props: ['🐔', '☀️'] },
      { text: 'Mm! A hot bun!', scene: 'pond', props: ['🥯'] },
    ],
  },
  {
    id: 'decodable-4-the-jam-van',
    title: 'The Jam Van',
    group: 'fljvw',
    tricky: ['the', 'we', 'was', 'of'],
    pages: [
      { text: 'We had a big red van.', scene: 'sand', props: ['🚐'] },
      { text: 'Pip got in the van.', scene: 'sand', props: ['🚐'] },
      { text: 'The van had lots of jam.', scene: 'sand', props: ['🚐', '🍯'] },
      { text: 'Jam on a bun! Jam on a leg!', scene: 'sand', props: ['🍯', '🦵'] },
      { text: 'The van fell in a bog. It was wet!', scene: 'pond', props: ['🚐', '💦'] },
      { text: 'Pip and Dad lift the van.', scene: 'pond', props: ['🚐', '💪'] },
      { text: 'Well! We can sit and lick the jam lids.', scene: 'sand', props: ['🍯'] },
    ],
  },
  {
    id: 'decodable-5-the-fish-shop',
    title: 'The Fish Shop',
    group: 'ck-sh-ch-th',
    tricky: ['the', 'to', 'said', 'was', 'of'],
    pages: [
      { text: 'Pip and Mum went to the fish shop.', scene: 'shop', props: ['🏪'] },
      { text: 'The fish shop had lots of fish.', scene: 'shop', props: ['🐟', '🐟'] },
      { text: 'Pip got fish and chips.', scene: 'shop', props: ['🐟', '🍟'] },
      { text: 'Then a duck said, Quack!', scene: 'pond', props: ['🦆'] },
      { text: 'The duck had a chip. Pip had a chip.', scene: 'pond', props: ['🦆', '🍟'] },
      { text: 'Pip shut the box.', scene: 'pond', props: ['📦'] },
      { text: 'Yum! That was the best lunch.', scene: 'pond', props: ['🦆', '😋'] },
    ],
  },
  {
    id: 'decodable-6-an-ant-in-a-pit',
    title: 'An Ant in a Pit',
    group: 'satpin',
    tricky: [],
    pages: [
      { text: 'Pip sits in a pit.', scene: 'sand', props: ['🕳️'] },
      { text: 'An ant! An ant sits in a pit.', scene: 'sand', props: ['🐜'] },
      { text: 'Pip pats an ant. Pat, pat, pat.', scene: 'sand', props: ['🐜'] },
      { text: 'An ant taps Pip. Tap, tap, tap.', scene: 'sand', props: ['🐜'] },
      { text: 'Pip tips a tin. An ant sits in a tin.', scene: 'sand', props: ['🥫', '🐜'] },
      { text: 'Pip naps in a pit. An ant naps in a tin.', scene: 'sand', props: ['😴', '🐜'] },
    ],
  },
  {
    id: 'decodable-7-pip-and-a-cap',
    title: 'Pip and a Cap',
    group: 'mdgock',
    tricky: ['no', 'go', 'to'],
    pages: [
      { text: 'Pip sits on a mat. Pip got a cap.', scene: 'home', props: ['🧢'] },
      { text: 'A cat is sad. A cat got no cap.', scene: 'home', props: ['🐱', '😢'] },
      { text: 'Pip and a cat go to a pot.', scene: 'home', props: ['🐱', '🪴'] },
      { text: 'Is a cap in a pot? No! A dog is in a pot.', scene: 'home', props: ['🐶', '🪴'] },
      { text: 'Pip and a cat go to a tin.', scene: 'home', props: ['🐱', '🥫'] },
      { text: 'Is a cap in a tin? No! A cod is in a tin.', scene: 'home', props: ['🐟', '🥫'] },
      { text: 'Pip and a cat go to a sack.', scene: 'home', props: ['🐱', '🎒'] },
      { text: 'A cap is in a sack! A cat got a cap.', scene: 'home', props: ['🐱', '🧢'] },
    ],
  },
  {
    id: 'decodable-8-pip-and-a-tin',
    title: 'Pip and a Tin',
    group: 'mdgock',
    tricky: ['no'],
    pages: [
      { text: 'Pip sat on a mat.', scene: 'home', props: [] },
      { text: 'Pip got a tin.', scene: 'home', props: ['🥫'] },
      { text: 'Pip taps a tin. Tap, tap!', scene: 'home', props: ['🥫'] },
      { text: 'Pip pops a top. Pop!', scene: 'home', props: ['🥫'] },
      { text: 'Is it a dog? No.', scene: 'home', props: ['🐶'] },
      { text: 'Is it a cat? No.', scene: 'home', props: ['🐱'] },
      { text: 'It is a sock!', scene: 'home', props: ['🧦'] },
      { text: 'Pip naps in a sock.', scene: 'home', props: ['🧦', '😴'] },
    ],
  },
  {
    id: 'decodable-9-the-bug-in-the-tub',
    title: 'The Bug in the Tub',
    group: 'eurhb',
    tricky: ['the'],
    pages: [
      { text: 'Pip is in a big tub.', scene: 'home', props: ['🛁'] },
      { text: 'A bug is on the tub.', scene: 'home', props: ['🛁', '🐞'] },
      { text: 'The bug can hop. Hop, hop, hop!', scene: 'home', props: ['🐞'] },
      { text: 'Up, up, up! The bug hops in the tub.', scene: 'home', props: ['🐞', '💦'] },
      { text: 'Pip and the bug get suds. Rub, rub, rub!', scene: 'home', props: ['🧼', '🫧'] },
      { text: 'Pip hugs the bug.', scene: 'home', props: ['🐞', '❤️'] },
      { text: 'Rub-a-dub-dub! Pip and the bug in the tub.', scene: 'home', props: ['🛁', '🐞'] },
    ],
  },
  {
    id: 'decodable-10-pip-and-the-pup',
    title: 'Pip and the Pup',
    group: 'eurhb',
    tricky: ['the', 'go', 'to'],
    pages: [
      { text: 'Pip is in the sun.', scene: 'sand', props: ['☀️'] },
      { text: 'Pip has a big pup.', scene: 'sand', props: ['🐶'] },
      { text: 'The pup can run. Pip can run.', scene: 'sand', props: ['🐶', '💨'] },
      { text: 'Pip and the pup run up and up.', scene: 'sand', props: ['🐶', '⛰️'] },
      { text: 'Go, Pip, go!', scene: 'sand', props: ['🏃'] },
      { text: 'Go, pup, go!', scene: 'sand', props: ['🐶'] },
      { text: 'Pip and the pup get to the top.', scene: 'sand', props: ['🐶', '🚩'] },
      { text: 'Pip and the pup nap in the sun.', scene: 'sand', props: ['🐶', '😴'] },
    ],
  },
  {
    id: 'decodable-11-pip-and-the-frog',
    title: 'Pip and the Frog',
    group: 'fljvw',
    tricky: ['the', 'to', 'be', 'was'],
    pages: [
      { text: 'Pip is at the pond. Pip sits on a log.', scene: 'pond', props: ['🪵'] },
      { text: 'A frog sits on the log.', scene: 'pond', props: ['🐸', '🪵'] },
      { text: 'The frog can hop. Hop, hop, hop!', scene: 'pond', props: ['🐸'] },
      { text: 'Pip hops on the log to the frog.', scene: 'pond', props: ['🐸', '🪵'] },
      { text: 'Pip and the frog jump in! Plop!', scene: 'pond', props: ['🐸', '💦'] },
      { text: 'Pip is wet. The frog is wet.', scene: 'pond', props: ['🐸', '💧'] },
      { text: 'It is fun to be wet!', scene: 'pond', props: ['💦'] },
      { text: 'Pip and the frog grin on the log. It was fun!', scene: 'pond', props: ['🐸', '😊'] },
    ],
  },
  {
    id: 'decodable-12-pip-and-the-vet',
    title: 'Pip and the Vet',
    group: 'fljvw',
    tricky: ['the', 'to', 'go', 'was'],
    pages: [
      { text: 'Pip had a doll. The doll was Meg.', scene: 'home', props: ['🪆'] },
      { text: 'Meg fell off the bed. Meg was not well.', scene: 'home', props: ['🪆', '🛏️'] },
      { text: 'Pip was sad. Pip had to go to the vet.', scene: 'home', props: ['😢'] },
      { text: 'The vet was Vic. Vic got Meg.', scene: 'shop', props: ['🩺', '🪆'] },
      { text: 'Vic felt the leg. The leg had a rip.', scene: 'shop', props: ['🩺', '🦵'] },
      { text: 'Vic can mend the leg. Vic set a pad on it.', scene: 'shop', props: ['🩹', '🪆'] },
      { text: 'Meg was well! Meg sat up.', scene: 'shop', props: ['🪆', '😊'] },
      { text: 'Pip hugs Meg. Vic is glad.', scene: 'shop', props: ['🪆', '❤️'] },
    ],
  },
  {
    id: 'decodable-13-the-fox-and-the-box',
    title: 'The Fox and the Box',
    group: 'xyzqu',
    tricky: ['the', 'was', 'we'],
    pages: [
      { text: 'Pip met a fox.', scene: 'sand', props: ['🦊'] },
      { text: 'The fox had a big box.', scene: 'sand', props: ['🦊', '📦'] },
      { text: 'The box had a rip. The fox was sad.', scene: 'sand', props: ['📦', '😢'] },
      { text: 'Pip got a kit.', scene: 'sand', props: ['🧰'] },
      { text: 'Pip and the fox fix the box.', scene: 'sand', props: ['🦊', '📦', '🧰'] },
      { text: 'Tap, tap, tap! Pip can fix the top.', scene: 'sand', props: ['🔨', '📦'] },
      { text: 'The fox is glad. We can sit in it!', scene: 'sand', props: ['🦊', '📦'] },
      { text: 'The fox naps in the box. Zzz!', scene: 'sand', props: ['🦊', '😴'] },
    ],
  },
  {
    id: 'decodable-14-the-chick-on-the-ship',
    title: 'The Chick on the Ship',
    group: 'ck-sh-ch-th',
    tricky: ['the', 'said'],
    pages: [
      { text: 'Pip and a chick get on a ship.', scene: 'pond', props: ['⛵', '🐥'] },
      { text: 'The ship can chug. Chug, chug, chug!', scene: 'pond', props: ['⛵'] },
      { text: 'The ship is quick! Splash!', scene: 'pond', props: ['⛵', '💦'] },
      { text: 'The chick has a red hat. Pip has a net.', scene: 'pond', props: ['🐥', '👒'] },
      { text: 'Pip gets a fish in the net.', scene: 'pond', props: ['🐟'] },
      { text: 'The chick gets a bug.', scene: 'pond', props: ['🐥', '🐛'] },
      { text: 'Yum, said the chick. This is fun, said Pip.', scene: 'pond', props: ['🐥', '😋'] },
      { text: 'The ship chugs back. Pip and the chick nap on the deck.', scene: 'pond', props: ['⛵', '😴'] },
    ],
  },
  {
    id: 'decodable-15-pip-and-the-moon',
    title: 'Pip and the Moon',
    group: 'ng-ee-oo-ai',
    tricky: ['the', 'to', 'all'],
    pages: [
      { text: 'Pip is in bed. Pip can not sleep.', scene: 'home', props: ['🛏️'] },
      { text: 'Pip looks up. Pip sees the moon!', scene: 'home', props: ['🌕'] },
      { text: 'Pip sings a song to the moon.', scene: 'home', props: ['🌕', '🎶'] },
      { text: 'Sing, sing, sing! A moon song!', scene: 'pond', props: ['🎶'] },
      { text: 'A frog sings back. Ribbit!', scene: 'pond', props: ['🐸'] },
      { text: 'Then a bee sings. Buzz, buzz!', scene: 'pond', props: ['🐝'] },
      { text: 'Pip and the frog and the bee all sing.', scene: 'pond', props: ['🐸', '🐝', '🎶'] },
      { text: 'Then Pip sleeps. Shh!', scene: 'home', props: ['😴'] },
    ],
  },
];

/** The words of a text, lowercased, without punctuation. */
export const wordsOf = (text: string) => (text.match(/[A-Za-z']+/g) ?? []).map((w) => w.toLowerCase());

const PIP = `<path d="M46 52 C 26 40, 10 46, 2 54 C 12 60, 26 66, 46 60 Z" fill="#ffb3cf" stroke="#f08fb3" stroke-width="2"/>
<ellipse cx="70" cy="56" rx="30" ry="17" fill="#ff9cc1"/>
<path d="M92 30 C 86 18, 80 14, 74 12 M98 26 C 98 14, 96 8, 92 2 M106 28 C 112 18, 118 14, 124 12" fill="none" stroke="#ff5e9a" stroke-width="5" stroke-linecap="round"/>
<circle cx="100" cy="46" r="24" fill="#ffa8c8"/>
<circle cx="108" cy="42" r="4.5" fill="#2b2140"/><circle cx="109.5" cy="40.5" r="1.5" fill="#fff"/>
<path d="M104 54 q 7 6 14 0" fill="none" stroke="#2b2140" stroke-width="3" stroke-linecap="round"/>`;

const SCENES: Record<DecodablePage['scene'], string> = {
  pond: `<rect width="400" height="260" fill="#8fd3f4"/><path d="M0 205 Q 200 175 400 205 L400 260 L0 260Z" fill="#f2d49b"/>`,
  sand: `<rect width="400" height="260" fill="#cdeefc"/><path d="M0 170 Q 200 140 400 170 L400 260 L0 260Z" fill="#f2d49b"/><circle cx="350" cy="40" r="22" fill="#ffd166"/>`,
  home: `<rect width="400" height="260" fill="#fbe8d3"/><rect y="200" width="400" height="60" fill="#c99b6d"/><rect x="40" y="40" width="90" height="70" rx="6" fill="#bfe9ff" stroke="#fff" stroke-width="6"/>`,
  shop: `<rect width="400" height="260" fill="#fff4e0"/><rect y="0" width="400" height="40" fill="#e85d75"/><path d="M0 40 h400" stroke="#fff" stroke-width="6" stroke-dasharray="20 20"/><rect y="200" width="400" height="60" fill="#d8b08c"/>`,
};

/** A simple CC0 page picture: the scene, Pip on the left, and the props as large emoji on the right. */
export function pageSvg(p: DecodablePage): string {
  // Three props sit closer and a little smaller so the first one clears Pip's face.
  const three = p.props.length > 2;
  const props = p.props
    .map((e, i) => `<text x="${(three ? 292 : 270) + (i - (p.props.length - 1) / 2) * (three ? 64 : 80)}" y="${150 + (i % 2) * 20}" font-size="${three ? 54 : 64}" text-anchor="middle" dominant-baseline="middle">${e}</text>`)
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 260">
${SCENES[p.scene]}
<g transform="translate(110 150) scale(1.3 1.3) translate(-70 -50)">
${PIP}
</g>${props}
</svg>
`;
}
