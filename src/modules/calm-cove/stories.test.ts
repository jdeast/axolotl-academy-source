import { describe, expect, it } from 'vitest';
import { validateStory, type Story } from './stories';

const files = import.meta.glob<Story>('../../../content/calm/stories/*.json', { eager: true, import: 'default' });
const stories = Object.entries(files);

describe("Pip's brave stories (C-12)", () => {
  it('ships at least three stories, each named after its file', () => {
    expect(stories.length).toBeGreaterThanOrEqual(3);
    for (const [path, s] of stories) expect(path.endsWith(`/${s.id}.json`)).toBe(true);
  });

  it.each(stories)('%s is scared, tries a small step, finds out, and keeps some fear (G2, C1)', (_, s) => {
    expect(validateStory(s)).toEqual([]);
  });

  it('catches stories that break the shape', () => {
    const good = stories[0][1];
    expect(validateStory({ ...good, fearAfter: 0 })).toContain('fearAfter must be 1 to fearBefore: some fear stays');
    expect(validateStory({ ...good, pages: [...good.pages].reverse() }).some((e) => e.includes('backwards'))).toBe(true);
    const vanish = { ...good, pages: [...good.pages.slice(0, -1), { ...good.pages[good.pages.length - 1], text: 'And Pip was never scared again.' }] };
    expect(validateStory(vanish).some((e) => e.includes('vanish'))).toBe(true);
    const fearless = { ...good, pages: good.pages.map((p) => ({ ...p, pipScared: false })) };
    expect(validateStory(fearless)).toContain('Pip must show the fear on the scared page (G2)');
    expect(validateStory({ ...good, pages: good.pages.filter((p) => p.beat !== 'step') })).toContain('missing a "step" page');
  });
});
