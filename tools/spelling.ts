// Spelling lists for Spelling Bee (X-03), grouped by spelling pattern in a typical ages 6 to 10 order. Each word has
// a short original sentence that is read aloud, so homophones (there, their) are clear. `tools/make-spelling.ts`
// writes content/spelling/words.json; tools/spelling.test.ts checks the committed file matches.
import type { Deck, Item } from '../src/learning/types';

export const SPELLING: { group: string; title: string; words: [string, string][] }[] = [
  {
    group: 'short-vowels',
    title: 'Short vowels',
    words: [
      ['stamp', 'Put a stamp on the letter.'],
      ['crust', 'I left the crust on my plate.'],
      ['blend', 'Blend the sounds to read the word.'],
      ['twist', 'Twist the lid to open the jar.'],
      ['plump', 'The plump hen sat on her eggs.'],
      ['frost', 'There was frost on the grass this morning.'],
      ['sprint', 'We had to sprint to catch the bus.'],
      ['trunk', 'The elephant lifted its trunk.'],
      ['cliff', 'The bird nested on the cliff.'],
      ['smell', 'I love the smell of fresh bread.'],
    ],
  },
  {
    group: 'digraphs',
    title: 'sh ch th ck wh',
    words: [
      ['chest', 'The pirate opened the chest.'],
      ['thick', 'The soup was thick and warm.'],
      ['whisk', 'Whisk the eggs in a bowl.'],
      ['shrink', 'Wool can shrink in hot water.'],
      ['which', 'Which hat do you like best?'],
      ['crunch', 'The leaves crunch under my boots.'],
      ['thrash', 'The fish began to thrash in the net.'],
      ['speck', 'There is a speck of paint on your nose.'],
      ['when', 'When is your birthday?'],
      ['month', 'My birthday is next month.'],
    ],
  },
  {
    group: 'magic-e',
    title: 'Magic e',
    words: [
      ['snake', 'The snake slid under a rock.'],
      ['shine', 'The stars shine at night.'],
      ['stone', 'She skipped a stone across the pond.'],
      ['flute', 'He plays the flute in the band.'],
      ['plane', 'The plane flew above the clouds.'],
      ['smile', 'Your smile makes me happy.'],
      ['globe', 'Find our country on the globe.'],
      ['cube', 'Drop an ice cube in the glass.'],
      ['theme', 'The party had an ocean theme.'],
      ['while', 'Read a book while you wait.'],
    ],
  },
  {
    group: 'vowel-teams',
    title: 'ai ay ee ea oa ow',
    words: [
      ['train', 'The train stopped at the station.'],
      ['spray', 'The waves sent spray into the air.'],
      ['sleep', 'The cat likes to sleep in the sun.'],
      ['beach', 'We built a castle on the beach.'],
      ['float', 'Boats float on the water.'],
      ['snow', 'The snow fell all night.'],
      ['paint', 'Let us paint a picture.'],
      ['dream', 'I had a dream about dragons.'],
      ['toast', 'I like jam on my toast.'],
      ['yellow', 'The sunflower is bright yellow.'],
    ],
  },
  {
    group: 'oo-ew-ou-ow',
    title: 'oo ew ou ow oi oy',
    words: [
      ['spoon', 'Stir the soup with a spoon.'],
      ['blew', 'The wind blew my hat away.'],
      ['cloud', 'That cloud looks like a rabbit.'],
      ['crown', 'The queen wore a gold crown.'],
      ['coin', 'I found a coin under the sofa.'],
      ['enjoy', 'I hope you enjoy the show.'],
      ['shook', 'The dog shook water off its fur.'],
      ['mouth', 'Open your mouth and say ah.'],
      ['point', 'Point to the red one.'],
      ['threw', 'She threw the ball to me.'],
    ],
  },
  {
    group: 'r-controlled',
    title: 'ar or er ir ur',
    words: [
      ['start', 'Start the race when I clap.'],
      ['storm', 'The storm shook the windows.'],
      ['bird', 'A bird sang outside my window.'],
      ['turn', 'It is your turn to roll the dice.'],
      ['her', 'Give the book to her.'],
      ['shark', 'A shark swam past the boat.'],
      ['short', 'The short path goes over the hill.'],
      ['first', 'Who will go first?'],
      ['church', 'The church bell rang at noon.'],
      ['farmer', 'The farmer fed the pigs.'],
    ],
  },
  {
    group: 'endings',
    title: 'Adding -ing -ed -er',
    words: [
      ['jumped', 'The frog jumped into the pond.'],
      ['running', 'We were running in the park.'],
      ['hoping', 'I am hoping it will not rain.'],
      ['stopped', 'The car stopped at the light.'],
      ['bigger', 'An elephant is bigger than a mouse.'],
      ['baked', 'Grandma baked a cherry pie.'],
      ['swimming', 'We go swimming on Saturdays.'],
      ['skated', 'She skated across the ice.'],
      ['hottest', 'Today is the hottest day of the year.'],
      ['smiling', 'Everyone in the photo is smiling.'],
    ],
  },
  {
    group: 'tricky-words',
    title: 'Tricky words',
    words: [
      ['because', 'I wore boots because it was muddy.'],
      ['friend', 'My friend sat next to me.'],
      ['people', 'Lots of people came to the fair.'],
      ['could', 'Could you pass the salt, please?'],
      ['would', 'Would you like some juice?'],
      ['said', 'Mom said it was time for bed.'],
      ['again', 'Can we play that game again?'],
      ['school', 'We walk to school together.'],
      ['every', 'I brush my teeth every morning.'],
      ['many', 'How many shells did you find?'],
    ],
  },
  {
    group: 'homophones',
    title: 'Sound-alike words',
    words: [
      ['there', 'Put the box over there.'],
      ['their', 'The children put on their coats.'],
      ['two', 'I have two sisters.'],
      ['too', 'Can I come too?'],
      ['here', 'Come here and look at this.'],
      ['hear', 'Can you hear the birds singing?'],
      ['write', 'Write your name at the top.'],
      ['right', 'Turn right at the corner.'],
      ['sea', 'The sea was calm and blue.'],
      ['see', 'I can see the moon.'],
    ],
  },
  {
    group: 'silent-letters',
    title: 'kn wr mb igh',
    words: [
      ['knee', 'I bumped my knee on the table.'],
      ['knock', 'Knock on the door before you come in.'],
      ['wrap', 'Help me wrap the present.'],
      ['wrong', 'That answer was wrong, so I tried again.'],
      ['lamb', 'The lamb stayed close to its mother.'],
      ['thumb', 'I hurt my thumb on the door.'],
      ['night', 'The owl hunts at night.'],
      ['light', 'Turn on the light, please.'],
      ['bright', 'The sun is very bright today.'],
      ['know', 'I know the answer.'],
    ],
  },
  {
    group: 'longer-words',
    title: '-tion -ture -ous and more',
    words: [
      ['station', 'Meet me at the train station.'],
      ['picture', 'She drew a picture of her dog.'],
      ['famous', 'The singer was very famous.'],
      ['question', 'Raise your hand to ask a question.'],
      ['adventure', 'Our trip was a big adventure.'],
      ['different', 'Every snowflake is different.'],
      ['important', 'It is important to drink water.'],
      ['beautiful', 'What a beautiful sunset.'],
      ['surprise', 'We planned a surprise party.'],
      ['favorite', 'Blue is my favorite color.'],
    ],
  },
];

/** Where the word sits in its sentence, matched as a whole word, any case. */
export const findWord = (sentence: string, word: string) => sentence.search(new RegExp(`\\b${word}\\b`, 'i'));

/** Youngest age each group suits (learning/placement.ts): older children are checked on these, not taught them. */
export const SPELLING_AGES: Record<string, number> = {
  'short-vowels': 6,
  digraphs: 6,
  'magic-e': 7,
  'vowel-teams': 7,
  'oo-ew-ou-ow': 7,
  'r-controlled': 8,
  endings: 8,
  'tricky-words': 8,
  homophones: 9,
  'silent-letters': 9,
  'longer-words': 10,
};

export function spellingDeck(): Deck {
  const items: Item[] = SPELLING.flatMap((g) =>
    g.words.map(([word, sentence]) => ({
      id: `s-${word}`,
      prompt: sentence,
      answer: word,
      model: { kind: 'spell', sentence },
      group: g.group,
    })),
  );
  return { id: 'spelling', title: 'Spelling', groups: SPELLING.map((g) => g.group), groupAges: SPELLING_AGES, items };
}
