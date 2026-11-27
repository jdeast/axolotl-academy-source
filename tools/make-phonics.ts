/// <reference types="node" />
// Writes content/phonics/*.json from tools/phonics.ts. Run: npm run phonics
import { mkdirSync, writeFileSync } from 'node:fs';
import { assertDeck } from '../src/learning/deck';
import { buildPhonics } from './phonics';

const out = new URL('../content/phonics/', import.meta.url);
mkdirSync(out, { recursive: true });
const p = buildPhonics();
const write = (name: string, v: unknown) => writeFileSync(new URL(name, out), JSON.stringify(v, null, 1) + '\n');
write('sounds.json', p.data);
write('pictures.json', p.pictures);
for (const deck of [p.letters, p.words, p.tricky]) {
  assertDeck(deck);
  write(`${deck.id}.json`, deck);
  console.log(`content/phonics/${deck.id}.json  ${deck.items.length} items`);
}
