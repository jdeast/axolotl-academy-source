/// <reference types="node" />
// Writes content/facts/<deck>.json from tools/decks.ts. Run: npm run decks
import { mkdirSync, writeFileSync } from 'node:fs';
import { assertDeck } from '../src/learning/deck';
import { ALL_DECKS } from './decks';

const out = new URL('../content/facts/', import.meta.url);
mkdirSync(out, { recursive: true });
for (const deck of ALL_DECKS()) {
  assertDeck(deck);
  writeFileSync(new URL(`${deck.id}.json`, out), JSON.stringify(deck, null, 1) + '\n');
  console.log(`content/facts/${deck.id}.json  ${deck.items.length} items, ${deck.groups.length} groups`);
}
