/// <reference types="node" />
// Writes content/spelling/words.json from tools/spelling.ts. Run: npm run spelling
import { mkdirSync, writeFileSync } from 'node:fs';
import { assertDeck } from '../src/learning/deck';
import { spellingDeck } from './spelling';

const out = new URL('../content/spelling/', import.meta.url);
mkdirSync(out, { recursive: true });
const deck = assertDeck(spellingDeck());
writeFileSync(new URL('words.json', out), JSON.stringify(deck, null, 1) + '\n');
console.log(`content/spelling/words.json  ${deck.items.length} words, ${deck.groups.length} groups`);
