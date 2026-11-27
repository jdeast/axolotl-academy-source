import { describe, expect, it } from 'vitest';
import data from '../../../content/dictionary/words.json';
import { baseForms, define, validateDictionary, type Dictionary, type Forms } from './dictionary';

const dict = data.words as Dictionary;
const forms = data.forms as Forms;

describe('bundled dictionary', () => {
  it('is valid, with short definitions', () => {
    expect(validateDictionary(dict, forms)).toEqual([]);
    expect(Object.keys(dict).length).toBeGreaterThanOrEqual(3000);
  });
});

describe('finding the base form', () => {
  const cases: [string, string][] = [
    ['startled', 'startle'],
    ['Startled,', 'startle'],
    ['anxiously', 'anxious'],
    ['comrades', 'comrade'],
    ['poppies', 'poppy'],
    ['scampered', 'scamper'],
    ['glistened', 'glisten'],
    ['trembling', 'tremble'],
    ['whirled', 'whirl'],
    ['gratefully', 'grateful'],
    ['emeralds', 'emerald'],
    ['sorceresses', 'sorceress'],
    ['curiously', 'curious'],
    ['studded', 'stud'],
    ['tinsmith’s', 'tinsmith'],
  ];
  for (const [word, base] of cases) {
    it(`${word} -> ${base}`, () => expect(define(dict, word)?.word).toBe(base));
  }

  it('finds irregular forms through the forms table', () => {
    expect(define(dict, 'crept', forms)?.word).toBe('creep');
    expect(define(dict, 'Knelt', forms)?.word).toBe('kneel');
    expect(define(dict, 'crept')).toBeNull();
    expect(validateDictionary({ a: { def: 'x' } } as Dictionary, { b: 'zz' })).toEqual(['b: form points at missing entry zz']);
  });

  it('returns null for words not in the dictionary, and handles empty input', () => {
    expect(define(dict, 'the')).toBeNull();
    expect(baseForms('...')).toEqual([]);
  });
});
