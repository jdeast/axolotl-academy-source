import { describe, expect, it } from 'vitest';
import { lettersThrough, offenders, parseDraft, storyPrompt, trickyThrough } from './storyCheck';

describe('AI story checks', () => {
  it('flags words that do not decode with the letters taught so far', () => {
    expect(offenders(['Pip sits in a tin.'], 'satpin')).toEqual([]);
    expect(offenders(['Pip and a dog.'], 'satpin')).toEqual(['and', 'dog']);
    expect(offenders(['Pip and a dog.'], 'mdgock')).toEqual([]);
    expect(offenders(['The hen ran to the hut.'], 'eurhb')).toEqual([]); // "the" and "to" are tricky by then
  });

  it('knows the letters and tricky words per group', () => {
    expect(lettersThrough('satpin')).toEqual(['s', 'a', 't', 'p', 'i', 'n']);
    expect(trickyThrough('satpin')).toEqual([]);
    expect(trickyThrough('eurhb')).toContain('the');
  });

  it('parses a reply, fixes unknown scenes, and lists the tricky words used', () => {
    const reply = '```json\n' + JSON.stringify({ title: 'Pip and the Hen', pages: Array.from({ length: 6 }, () => ({ text: 'The hen sat.', scene: 'moon', props: ['🐔'] })) }) + '\n```';
    const r = parseDraft(reply, 'eurhb');
    expect('draft' in r && r.draft.pages[0].scene).toBe('pond');
    expect('draft' in r && r.draft.tricky).toEqual(['the']);
    expect(parseDraft('nope', 'eurhb')).toEqual({ error: 'The reply was not valid JSON.' });
  });

  it('feeds back words to avoid', () => {
    expect(storyPrompt('satpin', 'a picnic', ['dog']).user).toContain('cannot read yet: dog');
  });
});
