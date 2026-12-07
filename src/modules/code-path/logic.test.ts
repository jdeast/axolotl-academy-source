import { describe, expect, it } from 'vitest';
import data from '../../../content/code-path/levels.json';
import {
  addCard,
  cardCount,
  fillTry,
  find,
  isComplete,
  nextCount,
  parentOf,
  parse,
  levelView,
  readLevel,
  removeCard,
  run,
  setCount,
  tierOf,
  toolsUsed,
  type Tier,
  type LevelData,
} from './logic';

const levels = data.levels as LevelData[];

describe('levels', () => {
  it('every level is solved by its solution within its card limit, with its own tools', () => {
    levels.forEach((d, i) => {
      const lv = readLevel(d);
      const prog = parse(d.solution);
      expect(run(lv, prog).outcome, `level ${i + 1}`).toBe('goal');
      expect(cardCount(prog), `level ${i + 1}`).toBeLessThanOrEqual(d.max);
      for (const t of toolsUsed(prog)) expect(d.tools, `level ${i + 1}`).toContain(t);
    });
  });

  it('loop levels cannot be done with arrows alone', () => {
    levels.forEach((d, i) => {
      if (!d.tools.includes('loop')) return;
      expect(run(readLevel(d), parse(d.solution)).steps.length, `level ${i + 1}`).toBeGreaterThan(d.max);
    });
  });
});

describe('running', () => {
  const lv = readLevel({ map: ['P.#', '..*'], max: 9, tools: ['move'], solution: '' });

  it('stops at a rock', () => {
    const r = run(lv, parse('R R'));
    expect(r.outcome).toBe('bump');
    expect(r.steps.at(-1)).toMatchObject({ at: [1, 0], bump: true });
  });

  it('stops at the edge of the pond', () => {
    expect(run(lv, parse('U')).outcome).toBe('bump');
  });

  it('stops as soon as it reaches the star, and says when cards run out first', () => {
    expect(run(lv, parse('D R R L L L')).outcome).toBe('goal');
    expect(run(lv, parse('D R')).outcome).toBe('short');
  });

  it('a try card goes the other way at a rock', () => {
    const r = run(lv, parse('R R/D R'));
    expect(r.outcome).toBe('goal');
    expect(r.steps.map((s) => s.at)).toEqual([
      [1, 0],
      [1, 1],
      [2, 1],
    ]);
  });

  it('an until-star loop that stops moving ends instead of spinning', () => {
    expect(run(lv, parse('*(U/L)')).outcome).toBe('bump');
    expect(run(readLevel({ map: ['P#', '#*'], max: 9, tools: [], solution: '' }), parse('*()')).outcome).toBe('too-long');
  });

  it('remembers which card made each move', () => {
    const prog = parse('2(R)');
    const r = run(readLevel({ map: ['P..*'], max: 9, tools: [], solution: '' }), prog);
    expect(r.steps.map((s) => s.card)).toEqual([1, 1]);
  });
});

describe('editing', () => {
  it('adds cards to the main row or inside a loop, and removes them', () => {
    let p = addCard([], null, { id: 1, t: 'loop', n: 2, body: [] });
    p = addCard(p, 1, { id: 2, t: 'move', d: 'R' });
    p = addCard(p, null, { id: 3, t: 'move', d: 'D' });
    expect(cardCount(p)).toBe(3);
    expect(parentOf(p, 2)).toBe(1);
    expect(parentOf(p, 3)).toBeNull();
    expect(removeCard(p, 1)).toEqual([{ id: 3, t: 'move', d: 'D' }]);
  });

  it('cycles loop counts and fills try cards one way at a time', () => {
    expect(nextCount(2)).toBe(3);
    expect(nextCount(9)).toBe(2);
    let p = setCount(parse('2(R)'), 2, 5);
    expect(find(p, 2)).toMatchObject({ n: 5 });
    p = [{ id: 1, t: 'try', d: null, alt: null }];
    expect(isComplete(p)).toBe(false);
    const a = fillTry(p, 1, 'R');
    expect(a.full).toBe(false);
    const b = fillTry(a.prog, 1, 'D');
    expect(b.full).toBe(true);
    expect(isComplete(b.prog)).toBe(true);
    expect(find(b.prog, 1)).toMatchObject({ d: 'R', alt: 'D' });
  });
});

describe('which levels she sees', () => {
  const tiers: Tier[] = ['move', 'move', 'loop', 'loop', 'try', 'try'];
  const open = (age: number, solved: number[], easy = false) => levelView(tiers, age, solved, easy).filter((l) => l.open).map((l) => l.index);
  const shown = (age: number, easy = false) => levelView(tiers, age, [], easy).map((l) => l.index);

  it('opens the next level when one is solved', () => {
    expect(open(5, [])).toEqual([0, 1]);
    expect(open(5, [1])).toEqual([0, 1, 2]);
  });

  it('opens tiers that suit her age', () => {
    expect(open(7, [])).toEqual([0, 1, 2, 3]);
    expect(open(8, [], true)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('hides tiers far below her age, never the last', () => {
    expect(shown(8)).toEqual([2, 3, 4, 5]);
    expect(shown(8, true)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(shown(15)).toEqual([4, 5]);
    expect(tierOf(['move', 'loop'])).toBe('loop');
  });
});
