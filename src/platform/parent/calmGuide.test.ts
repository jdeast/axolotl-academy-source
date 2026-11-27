import { describe, expect, it } from 'vitest';
import guide from '../../../content/calm/parent-guide.json';

const evidence = Object.values(import.meta.glob('../../../docs/EVIDENCE.md', { query: '?raw', import: 'default', eager: true }))[0] as string;

/** The paragraph under "What the parent screen says", with internal source markers removed. */
function parentScreenText(md: string): string {
  const section = md.split('### What the parent screen says')[1].split('###')[0];
  return section
    .replace(/\s*\((m|C\d+)\)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

describe('Calm Cove parent guide (C-06)', () => {
  it('the "not treatment" and seek-help text matches EVIDENCE.md word for word', () => {
    expect(guide.notTreatment).toBe(parentScreenText(evidence));
  });

  it('has the five cards from MODULES.md', () => {
    expect(guide.cards.map((c) => c.id)).toEqual(['reef', 'sentence', 'accommodation', 'praise', 'calm-times']);
    for (const c of guide.cards) {
      expect(c.title.trim()).not.toBe('');
      expect(c.body.length).toBeGreaterThan(0);
    }
  });

  it('includes the acknowledge-plus-confidence sentence (EVIDENCE C2)', () => {
    expect(JSON.stringify(guide)).toContain('This is hard for you, and I know you can do it.');
  });

  it('has no external links', () => {
    expect(JSON.stringify(guide)).not.toMatch(/https?:|www\./);
  });
});
