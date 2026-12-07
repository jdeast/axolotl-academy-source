import { describe, expect, it } from 'vitest';
import { addWin, ageRung, easyFrom, isEasy, openCount, shownRungs, showsEasy, topRung, WINS_TO_OPEN, type Rung } from './levels';

const ladder: Rung<number>[] = [
  { value: 3, minAge: 3 },
  { value: 4, minAge: 3 },
  { value: 6, minAge: 5 },
  { value: 8, minAge: 5 },
  { value: 12, minAge: 7 },
  { value: 16, minAge: 9 },
];
const values = (r: { value: number }[]) => r.map((x) => x.value);

describe('level ladders', () => {
  it('opens rungs by age', () => {
    expect(openCount(ladder, 5, {})).toBe(4);
    expect(openCount(ladder, 9, {})).toBe(6);
    expect(openCount(ladder, 1, {})).toBe(1);
  });

  it('opens one more rung per rung beaten enough times', () => {
    expect(openCount(ladder, 5, { 8: WINS_TO_OPEN - 1 })).toBe(4);
    expect(openCount(ladder, 5, { 8: WINS_TO_OPEN })).toBe(5);
    expect(openCount(ladder, 5, { 8: WINS_TO_OPEN, 12: WINS_TO_OPEN })).toBe(6);
    // Wins on a rung that is not yet open do not skip ahead.
    expect(openCount(ladder, 5, { 12: 9 })).toBe(4);
  });

  it('marks rungs opened by wins as earned', () => {
    const shown = shownRungs(ladder, 5, { 8: 3 }, false);
    expect(values(shown)).toEqual([3, 4, 6, 8, 12]);
    expect(shown.map((r) => r.earned)).toEqual([false, false, false, false, true]);
  });

  it('hides rungs far below her age, keeping at least three', () => {
    expect(isEasy(3, 6)).toBe(true);
    expect(isEasy(3, 5)).toBe(false);
    expect(values(shownRungs(ladder, 9, {}, false))).toEqual([8, 12, 16]);
    expect(values(shownRungs(ladder, 10, { 16: 0 }, false))).toEqual([8, 12, 16]);
    expect(values(shownRungs(ladder, 8, {}, false))).toEqual([6, 8, 12]);
    expect(values(shownRungs(ladder, 12, {}, false))).toEqual([8, 12, 16]);
  });

  it('shows easy rungs when a grown-up turned them on', () => {
    expect(values(shownRungs(ladder, 9, {}, true))).toEqual([3, 4, 6, 8, 12, 16]);
    expect(showsEasy({ showEasy: true })).toBe(true);
    expect(showsEasy({})).toBe(false);
  });

  it('finds the top and age rungs', () => {
    expect(topRung(ladder, 5, { 8: 3 }).value).toBe(12);
    expect(ageRung(ladder, 5).value).toBe(8);
    expect(ageRung(ladder, 1).value).toBe(3);
  });

  it('counts wins and says when easy rungs start hiding', () => {
    expect(addWin(addWin({}, 8), 8)).toEqual({ 8: 2 });
    expect(easyFrom(ladder)).toBe(6);
  });
});
