import { describe, expect, it } from 'vitest';
import { LEVELS, byLevel, guideState, learnPhase, parseTutorial, stepState, validateTutorial } from './tutorial';

const files = import.meta.glob('../../../content/tutorials/*.svg', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const all = Object.entries(files).map(([p, text]) => parseTutorial(p.split('/').pop()!.replace('.svg', ''), text));

describe('starter tutorials', () => {
  it('at least 8, covering all three levels', () => {
    expect(all.length).toBeGreaterThanOrEqual(8);
    expect(new Set(all.map((t) => t.level))).toEqual(new Set(LEVELS));
  });

  for (const t of all) {
    it(`${t.id} is valid`, () => expect(validateTutorial(t)).toEqual([]));
  }

  it('harder levels have more steps on average', () => {
    const avg = (l: string) => {
      const ts = all.filter((t) => t.level === l);
      return ts.reduce((s, t) => s + t.steps.length, 0) / ts.length;
    };
    expect(avg('easy')).toBeLessThan(avg('medium'));
    expect(avg('medium')).toBeLessThan(avg('hard'));
  });
});

describe('parseTutorial', () => {
  it('reads metadata and orders steps by number, not file order', () => {
    const t = parseTutorial(
      'x',
      '<svg viewBox="0 0 100 100" data-title="X" data-level="easy"><g id="step-2"><path d="M2 2"/></g><g id="step-1"><path d="M1 1"/><path d="M1 2"/></g></svg>',
    );
    expect(t).toEqual({ id: 'x', title: 'X', level: 'easy', viewBox: '0 0 100 100', steps: [['M1 1', 'M1 2'], ['M2 2']] });
    expect(validateTutorial(t)).toContain('needs at least 3 steps');
  });
});

describe('player', () => {
  it('shows earlier steps as done, the current one as now, later ones hidden', () => {
    expect([0, 1, 2].map((s) => stepState(s, 1))).toEqual(['done', 'now', 'later']);
  });

  it('lists easy first', () => {
    expect(byLevel(all)[0].level).toBe('easy');
    expect(byLevel(all)[all.length - 1].level).toBe('hard');
  });
});

describe('learn to draw phases', () => {
  it('traces each step in turn, then colors with the guide gone', () => {
    expect(learnPhase(0, 3)).toEqual({ kind: 'trace', step: 0 });
    expect(learnPhase(2, 3)).toEqual({ kind: 'trace', step: 2 });
    expect(learnPhase(3, 3)).toEqual({ kind: 'color' });
    const p = learnPhase(1, 3);
    expect([0, 1, 2].map((s) => guideState(s, p))).toEqual(['faint', 'now', 'hidden']);
    expect(guideState(0, { kind: 'color' })).toBe('hidden');
  });
});
