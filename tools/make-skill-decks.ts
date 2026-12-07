/// <reference types="node" />
// Writes content/<module>/deck.json for the hands-on math modules from tools/skill-decks.ts. Run: npm run skill-decks
import { mkdirSync, writeFileSync } from 'node:fs';
import { assertDeck } from '../src/learning/deck';
import { SKILL_DECKS } from './skill-decks';

for (const deck of SKILL_DECKS()) {
  assertDeck(deck);
  const dir = new URL(`../content/${deck.id}/`, import.meta.url);
  mkdirSync(dir, { recursive: true });
  writeFileSync(new URL('deck.json', dir), JSON.stringify(deck, null, 1) + '\n');
  console.log(`content/${deck.id}/deck.json  ${deck.items.length} items, ${deck.groups.length} groups`);
}
