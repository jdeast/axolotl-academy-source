import { describe, expect, it } from 'vitest';
import { angleOf, dragHour, dragMinute, hourAngle, minuteAngle, nudge, parseTime, pickHand, startFor, timeText } from './logic';

describe('clock', () => {
  it('reads and writes times', () => {
    expect(timeText(0)).toBe('12:00');
    expect(timeText(3 * 60 + 5)).toBe('3:05');
    expect(parseTime('3:45')).toBe(225);
    expect(parseTime('12:30')).toBe(30);
    expect(timeText(parseTime('11:55'))).toBe('11:55');
  });

  it('places the hands like a real clock', () => {
    expect(minuteAngle(parseTime('3:15'))).toBe(90);
    expect(hourAngle(parseTime('3:30'))).toBe(105); // halfway from 3 to 4
    expect(angleOf(1, 0)).toBe(90);
    expect(angleOf(0, 1)).toBe(180);
  });

  it('the long hand snaps to five minutes and carries the hour past 12', () => {
    expect(timeText(dragMinute(parseTime('3:00'), 92))).toBe('3:15');
    expect(timeText(dragMinute(parseTime('3:55'), 6))).toBe('4:00');
    expect(timeText(dragMinute(parseTime('4:05'), 331))).toBe('3:55');
  });

  it('the short hand picks the hour and keeps the minutes', () => {
    expect(timeText(dragHour(parseTime('3:30'), 255))).toBe('8:30');
    expect(timeText(dragHour(parseTime('3:00'), 2))).toBe('12:00');
  });

  it('grabs the hand nearest the finger', () => {
    const t = parseTime('3:00'); // short hand at 90°, long at 0°
    expect(pickHand(t, 85, 0.9)).toBe('hour');
    expect(pickHand(t, 10, 0.9)).toBe('minute');
    expect(pickHand(t, 50, 0.3)).toBe('hour');
  });

  it('nudges wrap round the day and a question never starts on its answer', () => {
    expect(timeText(nudge(0, -5))).toBe('11:55');
    expect(startFor('12:00')).not.toBe(parseTime('12:00'));
    expect(startFor('3:00')).toBe(0);
  });
});
