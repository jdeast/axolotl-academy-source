import { describe, expect, it } from 'vitest';
import { buildPrompt, cacheKey, cleanReply, pickModels, remember, scriptedReply, statusVerdict, type TutorRequest } from './tutorLogic';

const req: TutorRequest = { subject: 'math', question: '7 × 8', answer: '56', given: '54', hint: '7 × 4 is 28. Double it.', age: 9 };

describe('tutor prompt', () => {
  it('sends the question, answers, hint and age, and nothing about who she is', () => {
    const p = buildPrompt(req);
    expect(p.system).toContain('9-year-old');
    expect(p.user).toContain('7 × 8');
    expect(p.user).toContain('56');
    expect(p.user).toContain('54');
    expect(p.user).toContain('Double it');
    expect(JSON.stringify(p)).not.toMatch(/name|profile/i);
  });

  it('cleans markdown and keeps it short, ending on a sentence', () => {
    expect(cleanReply('**Seven** times _eight_:\n\n# 56')).toBe('Seven times eight: 56');
    const long = 'One two three. '.repeat(40);
    const out = cleanReply(long, 100);
    expect(out.length).toBeLessThanOrEqual(100);
    expect(out.endsWith('.')).toBe(true);
  });

  it('falls back to the hint or the answer offline', () => {
    expect(scriptedReply(req)).toBe('7 × 4 is 28. Double it. The answer is 56.');
    expect(scriptedReply({ subject: 'spelling', question: 'friend', answer: 'friend', age: 9 })).toBe('It is spelled f r i e n d.');
  });
});

describe('model choice', () => {
  it('prefix-matches the ladder against live models, shortest name first, skipping dead and non-text ones', () => {
    const live = ['gemini-3.6-flash-preview', 'gemini-3.6-flash', 'gemini-3.6-flash-tts', 'gemini-3-pro-preview'];
    expect(pickModels(live, ['gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3-pro'])).toEqual(['gemini-3.6-flash', 'gemini-3-pro-preview']);
    expect(pickModels([], ['a', 'b'], new Set(['a']))).toEqual(['b']);
  });

  it('knows which errors mean try another model', () => {
    expect(statusVerdict(429)).toBe('next');
    expect(statusVerdict(503)).toBe('next');
    expect(statusVerdict(404)).toBe('dead');
    expect(statusVerdict(403)).toBe('stop');
  });
});

describe('cache', () => {
  it('keys on the question and her answer, and stays bounded', () => {
    expect(cacheKey(req)).not.toBe(cacheKey({ ...req, given: '58' }));
    let c: Record<string, string> = {};
    for (let i = 0; i < 5; i++) c = remember(c, `k${i}`, 'x', 3);
    expect(Object.keys(c)).toEqual(['k2', 'k3', 'k4']);
  });
});
