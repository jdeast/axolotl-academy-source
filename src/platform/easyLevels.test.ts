import { describe, expect, it } from 'vitest';
import { easyFrom } from './levels';
import { modules } from './registry';
import clock from '../../content/clock-shop/deck.json';
import coins from '../../content/coin-counter/deck.json';
import fractions from '../../content/fraction-kitchen/deck.json';
import map from '../../content/map-explorer/deck.json';
import spelling from '../../content/spelling/words.json';
import { SIZE_LADDER as MAZES } from '../modules/finger-maze/logic';
import { PAIRS_LADDER } from '../modules/memory-match/logic';
import { COUNT_LADDER } from '../modules/puzzle-pool/logic';
import { COLOR_LADDER, SIZE_LADDER as BOARDS } from '../modules/tide-fill/logic';
import { AI_LADDER } from '../modules/four-in-a-row/logic';
import { TIER_AGES } from '../modules/code-path/logic';
import { DECKS } from '../modules/number-reef/logic';

// The grown-up area lists what each module hides as too easy, and from what age (manifest easyLevels). Those ages
// must match the modules' own ladders, or a toggle would show for nothing (or be missing).

const fromAges = (ages: Record<string, number>) => Math.min(...Object.values(ages)) + 3;
const expected: Record<string, number> = {
  'number-reef': easyFrom(DECKS.map((d) => ({ value: d.id, minAge: d.minAge }))),
  'clock-shop': fromAges(clock.groupAges),
  'coin-counter': fromAges(coins.groupAges),
  'fraction-kitchen': fromAges(fractions.groupAges),
  'map-explorer': fromAges(map.groupAges),
  'spelling-bee': fromAges(spelling.groupAges),
  'code-path': fromAges(TIER_AGES),
  'finger-maze': easyFrom(MAZES),
  'memory-match': easyFrom(PAIRS_LADDER),
  'puzzle-pool': easyFrom(COUNT_LADDER),
  'tide-fill': Math.min(easyFrom(BOARDS), easyFrom(COLOR_LADDER)),
  'four-in-a-row': easyFrom(AI_LADDER),
};

describe('easy levels in the registry', () => {
  it('match each module ladder', () => {
    const listed = Object.fromEntries(modules.filter((m) => m.easyLevels).map((m) => [m.id, m.easyLevels!.from]));
    expect(listed).toEqual(expected);
  });
});
