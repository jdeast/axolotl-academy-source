import { describe, expect, it } from 'vitest';
import type { Item } from '../../learning/types';
import { mulberry32 } from '../../platform/rng';
import { answer, itemOf, startRun } from './logic';
import {
  CHOICES,
  clockErrors,
  choicesFor,
  commonErrors,
  copyKey,
  flashes,
  inputModeFor,
  spokenAnswer,
  spokenPrompt,
  timeWords,
} from './young';

const item = (prompt: string, ans: string, model?: Item['model']): Item => ({ id: prompt, prompt, answer: ans, group: 'g', model });

describe('input mode', () => {
  it('is chosen by age unless the parent set one', () => {
    expect(inputModeFor(5, {})).toBe('choice');
    expect(inputModeFor(9, {})).toBe('keypad');
    expect(inputModeFor(5, { input: 'keypad' })).toBe('keypad');
    expect(inputModeFor(9, { input: 'choice' })).toBe('choice');
    expect(inputModeFor(9, { input: 'nonsense' })).toBe('keypad');
  });
});

describe('choices', () => {
  const cases: [string, string][] = [
    ['3 + 4', '7'],
    ['0 + 1', '1'],
    ['12 − 5', '7'],
    ['5 − 5', '0'],
    ['7 + ? = 10', '3'],
    ['0 + ? = 10', '10'],
    ['6 × 7', '42'],
    ['0 × 0', '0'],
    ['42 ÷ 6', '7'],
    ['How many?', '1'],
  ];

  it('always hold the answer once and two distinct non-negative distractors', () => {
    for (const [prompt, ans] of cases) {
      for (let seed = 1; seed <= 20; seed++) {
        const c = choicesFor(item(prompt, ans), mulberry32(seed));
        expect(c.length, prompt).toBe(CHOICES);
        expect(new Set(c).size, prompt).toBe(CHOICES);
        expect(c.filter((x) => x === ans).length, prompt).toBe(1);
        expect(c.every((x) => /^\d+$/.test(x)), prompt).toBe(true);
      }
    }
  });

  it('draw distractors from common errors', () => {
    expect(commonErrors(item('6 × 7', '42'))).toEqual(expect.arrayContaining([48, 36, 49, 35, 13]));
    expect(commonErrors(item('12 − 5', '7'))).toEqual(expect.arrayContaining([8, 6, 17]));
    const seen = new Set<string>();
    for (let s = 1; s <= 30; s++) choicesFor(item('6 × 7', '42'), mulberry32(s)).forEach((x) => seen.add(x));
    seen.delete('42');
    expect(seen.size).toBeGreaterThan(2);
    for (const d of seen) expect(['48', '36', '49', '35']).toContain(d);
  });

  it('put the answer in every position over time', () => {
    const pos = new Set<number>();
    for (let s = 1; s <= 30; s++) pos.add(choicesFor(item('3 + 4', '7'), mulberry32(s)).indexOf('7'));
    expect(pos).toEqual(new Set([0, 1, 2]));
  });
});

describe('speech', () => {
  it('reads prompts and answers in plain words', () => {
    expect(spokenPrompt('3 + 4')).toBe('3 plus 4');
    expect(spokenPrompt('12 − 5')).toBe('12 take away 5');
    expect(spokenPrompt('7 + ? = 10')).toBe('7 and what make 10?');
    expect(spokenPrompt('How many?')).toBe('How many dots?');
    expect(spokenPrompt('6 × 7')).toBe('6 times 7');
    expect(spokenPrompt('42 ÷ 6')).toBe('42 divided by 6');
    expect(spokenAnswer(item('3 + 4', '7'))).toBe('3 plus 4 is 7.');
    expect(spokenAnswer(item('7 + ? = 10', '3'))).toBe('7 and 3 make 10.');
    expect(spokenAnswer(item('How many?', '4'))).toBe('4 dots.');
  });
});

describe('flash and calibration', () => {
  it('flashes only dot cards and keeps calibration per input mode', () => {
    expect(flashes(item('How many?', '3', { kind: 'dots', layout: 'dice', n: 3 }))).toBe(true);
    expect(flashes(item('3 + 4', '7', { kind: 'ten-frame', parts: [3, 4] }))).toBe(false);
    expect(copyKey('keypad')).toBe('copy-samples');
    expect(copyKey('choice')).toBe('copy-samples:choice');
  });

  it('logs choice answers as choice trials', () => {
    const deck = { id: 'add-10', title: 'A', groups: ['g'], items: [item('3 + 4', '7')].map((i) => ({ ...i, id: 'x' })) };
    const run = startRun(deck, {}, [], 0, mulberry32(1), 'choice');
    expect(answer(run, itemOf(run, 'x').answer, 900, 0, mulberry32(1)).trial.inputMode).toBe('choice');
  });
});

describe('clocks and fractions', () => {
  const clock = (h: number, m: number): Item => ({
    id: `c-${h}-${m}`,
    prompt: 'What time?',
    answer: `${h}:${String(m).padStart(2, '0')}`,
    model: { kind: 'clock', h, m },
    group: 'g',
  });

  it('reads times the way people say them', () => {
    expect(timeWords(3, 0)).toBe("three o'clock");
    expect(timeWords(3, 30)).toBe('half past three');
    expect(timeWords(12, 45)).toBe('a quarter to one');
    expect(timeWords(2, 50)).toBe('10 minutes to three');
    expect(spokenAnswer(clock(3, 15))).toBe('It is a quarter past three.');
  });

  it('offers the classic misreadings as clock choices, never the answer twice', () => {
    expect(clockErrors(3, 30)).toContain('4:30'); // short hand past halfway read as the next hour
    expect(clockErrors(3, 30)).toContain('3:06'); // long hand read as the number it points at
    for (const [h, m] of [[12, 0], [1, 55], [6, 30], [11, 45]]) {
      const c = choicesFor(clock(h, m), mulberry32(h * 60 + m));
      expect(c).toHaveLength(3);
      expect(new Set(c).size).toBe(3);
      expect(c).toContain(clock(h, m).answer);
      for (const x of c) expect(x).toMatch(/^\d{1,2}:\d\d$/);
    }
  });

  it('speaks fractions and suggests fraction-shaped errors', () => {
    const f: Item = { id: 'f', prompt: '¾ of 12', answer: '9', model: { kind: 'shares', n: 12, parts: 4, take: 3 }, group: 'g' };
    expect(spokenPrompt(f.prompt)).toBe('What is three quarters of 12?');
    expect(commonErrors(f).slice(0, 3)).toEqual([3, 3, 4]);
    expect(choicesFor(f, mulberry32(1))).toContain('9');
  });
});
