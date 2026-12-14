import { describe, expect, it } from 'vitest';
import colors from '../../../content/doodle-guess/robot-colors.json';
import doodles from '../../../content/doodle-guess/robot-doodles.json';
import model from '../../../content/doodle-guess/robot-model.json';
import words from '../../../content/doodle-guess/words.json';
import { mulberry32 } from '../../platform/rng';
import type { WordLists } from './logic';
import { choicesFor, colorize, drawDuration, drawnBy, fromLines, guess, isClosed, loadNet, logits, rasterize, robotSays, simplify, type RobotModel, type Strokes } from './robot';

const M = model as RobotModel;
const D = doodles as unknown as Record<string, Strokes[]>;
const net = loadNet(M);
const all = new Set(M.classes);

describe('the robot network', () => {
  it('matches the trainer: same pixels and logits for the check drawing', () => {
    const drawing = D[M.check.word][0];
    const px = rasterize(drawing);
    px.forEach((v, i) => expect(v).toBeCloseTo(M.check.pixels[i], 5));
    logits(net, px).forEach((z, i) => expect(z).toBeCloseTo(M.check.logits[i], 2));
  });

  it('knows every word it can draw, and recognizes its own drawings', () => {
    let right = 0;
    let total = 0;
    for (const [word, ds] of Object.entries(D)) {
      expect(all.has(word)).toBe(true);
      for (const d of ds) {
        total++;
        if (guess(net, d, all)[0].word === word) right++;
      }
    }
    expect(right / total).toBeGreaterThan(0.95);
  });

  it('only plays words from the lists, easy and medium, with at least 20 per level', () => {
    const lists = words as WordLists;
    for (const level of ['easy', 'medium'] as const) {
      expect(lists[level].filter((w) => all.has(w.word) && D[w.word]?.length).length).toBeGreaterThanOrEqual(20);
    }
    const known = new Set([...lists.easy, ...lists.medium].map((w) => w.word));
    expect(M.classes.every((c) => known.has(c))).toBe(true);
  });

  it('still recognizes a drawing redrawn by hand at another scale', () => {
    const word = M.classes[3];
    const d = D[word][0];
    const lines = d.map(([xs, ys]) => xs.map((x, i) => ({ x: 40 + x * 3.1, y: 70 + ys[i] * 3.1 })));
    expect(guess(net, fromLines(lines), all)[0].word).toBe(word);
  });

  it('guesses only among the allowed words, with probabilities that sum to 1', () => {
    const allowed = new Set(M.classes.slice(0, 5));
    const g = guess(net, D[M.classes[0]][0], allowed);
    expect(g.map((x) => x.word).every((w) => allowed.has(w))).toBe(true);
    expect(g.reduce((a, b) => a + b.p, 0)).toBeCloseTo(1, 6);
  });
});

describe('what the robot says', () => {
  it('calls the target as soon as it is the best guess, else a new sure guess, else thinks', () => {
    expect(robotSays([{ word: 'cat', p: 0.2 }], 'cat', [])).toEqual({ word: 'cat', right: true });
    expect(robotSays([{ word: 'dog', p: 0.5 }], 'cat', [])).toEqual({ word: 'dog', right: false });
    expect(robotSays([{ word: 'dog', p: 0.5 }], 'cat', ['dog'])).toBeNull();
    expect(robotSays([{ word: 'dog', p: 0.1 }], 'cat', [])).toBeNull();
    expect(robotSays([], 'cat', [])).toBeNull();
  });
});

describe('drawing helpers', () => {
  it('simplify keeps the ends and corners, drops points on a straight line', () => {
    expect(simplify([0, 1, 2, 3, 3], [0, 0, 0, 0, 5], 0.5)).toEqual([
      [0, 3, 3],
      [0, 0, 5],
    ]);
  });

  it('drawnBy grows stroke by stroke to the whole drawing', () => {
    const d: Strokes = [
      [
        [0, 1, 2],
        [0, 0, 0],
      ],
      [
        [5, 6],
        [5, 5],
      ],
    ];
    expect(drawnBy(d, 0)).toEqual([]);
    expect(drawnBy(d, 1)).toEqual([[[0], [0]]]);
    expect(drawnBy(d, drawDuration(d))).toEqual(d);
  });

  it('choices hold the answer once and no repeats', () => {
    const c = choicesFor('cat', ['cat', 'dog', 'sun', 'tree', 'moon'], 4, mulberry32(2));
    expect(c).toHaveLength(4);
    expect(new Set(c).size).toBe(4);
    expect(c).toContain('cat');
  });
});

describe('the robot colors in', () => {
  const ring: [number[], number[]] = [
    [100, 150, 150, 100, 102],
    [100, 100, 150, 150, 104],
  ];
  const line: [number[], number[]] = [
    [0, 255],
    [10, 12],
  ];
  const dot: [number[], number[]] = [
    [5, 6, 7, 5],
    [5, 6, 5, 5],
  ];
  it('fills only shapes whose ends meet and are big enough', () => {
    expect(isClosed(ring)).toBe(true);
    expect(isClosed(line)).toBe(false);
    expect(isClosed(dot)).toBe(false);
    expect(isClosed([[100, 200, 200, 100], [100, 100, 200, 200]])).toBe(false);
  });
  it('gives the biggest stroke the main color and the rest the palette in turn', () => {
    const c = colorize([line, ring, dot, line], ['red', 'green', 'brown']);
    expect(c.map((x) => x.color)).toEqual(['green', 'red', 'brown', 'green']);
    expect(c.map((x) => x.fill)).toEqual([false, true, false, false]);
    expect(colorize([ring, dot], ['blue']).map((x) => x.color)).toEqual(['blue', 'blue']);
  });
  it('has a palette for every word the robot draws', () => {
    for (const w of Object.keys(doodles)) expect((colors as Record<string, string[]>)[w]?.length, w).toBeGreaterThan(0);
  });
});
