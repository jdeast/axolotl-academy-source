import { describe, expect, it } from 'vitest';
import phrases from '../../../content/calm/phrases.json';
import { addBook, buildBook, type StoredBook, type Words } from './braveBook';
import { addStep, newReef, recordAttempt, type Fear } from './reef';

const words: Words = {
  guesses: Object.fromEntries(phrases.guesses.map((g) => [g.id, g.text])),
  outcomes: Object.fromEntries(phrases.outcomes.map((o) => [o.id, o.text])),
};

function finishedReef() {
  let r = newReef('Pet a big dog', 1, '🐶');
  const steps: [string, string, Fear][] = [
    ['b', 'Pet a small dog', 4],
    ['a', 'Look at dog pictures', 1],
  ];
  for (const [id, label, fear] of steps) r = addStep(r, { id, label, icon: '🐶', fear });
  r = recordAttempt(r, 'a', { ts: 1, guess: 'bad', outcome: 'ok', fearAfter: 1 }).reef;
  r = recordAttempt(r, 'b', { ts: 2, guess: 'hard', outcome: 'hard', fearAfter: 3 }).reef;
  r = recordAttempt(r, 'b', { ts: 3, guess: 'ok', outcome: 'fun', fearAfter: 2 }).reef;
  return r;
}

describe('buildBook', () => {
  const book = buildBook(finishedReef(), 'Mira', words);

  it('has a title page, one page per step in ladder order, and a closing page', () => {
    expect(book.title).toBe('How Mira got to the lighthouse');
    expect(book.pages.map((p) => p.stepId)).toEqual([null, 'a', 'b', null]);
    expect(book.pages[0].text).toBe('How Mira got to the lighthouse. The goal: Pet a big dog.');
  });

  it('tells each step with her first guess, what happened last time, and her tries', () => {
    expect(book.pages[1].text).toBe('Step 1: Look at dog pictures. Mira thought: something bad will happen. What happened: it was okay. Mira tried it once.');
    expect(book.pages[2].text).toBe('Step 2: Pet a small dog. Mira thought: it will be hard. What happened: it was fun. Mira tried it 2 times.');
  });

  it('keeps her own written words as she wrote them', () => {
    let r = finishedReef();
    r = recordAttempt(r, 'a', { ts: 9, guess: 'x', outcome: 'The dog licked my hand', fearAfter: 1 }).reef;
    expect(buildBook(r, 'Ada', words).pages[1].text).toContain('What happened: the dog licked my hand.');
  });

  it('counts every star', () => {
    expect(book.totalStars).toBe(3);
    expect(book.pages[book.pages.length - 1].text).toBe('Mira reached the lighthouse, with 3 brave stars. Every star was a try.');
  });
});

describe('the shelf (G4)', () => {
  it('adds new books in front and never drops old ones', () => {
    const b = (id: string): StoredBook => ({ id, createdAt: 1, coverKey: null, book: buildBook(finishedReef(), 'M', words) });
    let shelf = addBook([], b('one'));
    shelf = addBook(shelf, b('two'));
    expect(shelf.map((x) => x.id)).toEqual(['two', 'one']);
  });
});
