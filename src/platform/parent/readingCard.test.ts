import { describe, expect, it } from 'vitest';
import card from '../../../content/phonics/parent-card.json';

const evidence = Object.values(import.meta.glob('../../../docs/EVIDENCE.md', { query: '?raw', import: 'default', eager: true }))[0] as string;
const t5 = evidence.split('\n').find((l) => l.startsWith('| T5 '))!;

describe('Sound Shore parent card (T-05)', () => {
  it('carries the three prompts EVIDENCE T5 names, in its words', () => {
    const prompts = t5.match(/\(([^)]*ask what and why[^)]*)\)/)![1].split(', ').map((p) => p.trim());
    expect(prompts).toEqual(['ask what and why', 'expand her answer', 'let her tell it']);
    expect(card.prompts.map((p) => p.title.toLowerCase())).toEqual(prompts);
  });

  it('says story time matters more than the tutor, and keeps read-aloud untouched (T1, T5, T6)', () => {
    expect(card.lead).toContain('Story time matters more than the tutor.');
    expect(t5).toContain('Keep read-aloud and familiar picture books untouched.');
    expect(card.keep).toMatch(/familiar picture books and your read-aloud just as they are/);
  });

  it('has no external links', () => {
    expect(JSON.stringify(card)).not.toMatch(/https?:|www\./);
  });
});
