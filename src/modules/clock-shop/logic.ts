// Clock Shop: set a toy clock to a time. The clock is geared like a real one: the hands move together, and the
// time is kept as minutes after 12:00 (0 to 719) in 5-minute steps. Pure: angles, dragging, text.

export const DAY = 720;
export const STEP = 5;

const mod = (a: number, n: number) => ((a % n) + n) % n;

/** Degrees clockwise from 12 o'clock. */
export const minuteAngle = (t: number) => mod(t, 60) * 6;
export const hourAngle = (t: number) => mod(t, DAY) * 0.5;

/** Angle of a point around a centre, degrees clockwise from straight up (screen coordinates, y down). */
export function angleOf(dx: number, dy: number): number {
  return mod((Math.atan2(dx, -dy) * 180) / Math.PI, 360);
}

const angleGap = (a: number, b: number) => {
  const d = mod(a - b, 360);
  return Math.min(d, 360 - d);
};

/**
 * Moving the long hand to an angle: it snaps to the nearest 5 minutes and goes the short way round, so passing 12
 * carries the hour on (or back), as on a real clock.
 */
export function dragMinute(t: number, angle: number): number {
  const m = mod(Math.round(angle / 6 / STEP) * STEP, 60);
  const delta = mod(m - mod(t, 60) + 30, 60) - 30;
  return mod(t + delta, DAY);
}

/** Moving the short hand picks the hour and keeps the minutes. */
export function dragHour(t: number, angle: number): number {
  const m = mod(t, 60);
  const h = mod(Math.round((angle - m * 0.5) / 30), 12);
  return h * 60 + m;
}

/** Which hand a touch grabs: the one pointing nearest; near the middle, the short one wins a close call. */
export function pickHand(t: number, angle: number, radiusFraction: number): 'hour' | 'minute' {
  const dm = angleGap(angle, minuteAngle(t));
  const dh = angleGap(angle, hourAngle(t));
  if (radiusFraction < 0.5 && dh < 45) return 'hour';
  return dm <= dh ? 'minute' : 'hour';
}

export const nudge = (t: number, minutes: number) => mod(t + minutes, DAY);

/** "3:05"; midnight and noon read 12. */
export function timeText(t: number): string {
  const h = Math.floor(mod(t, DAY) / 60) || 12;
  return `${h}:${String(mod(t, 60)).padStart(2, '0')}`;
}

export function parseTime(s: string): number {
  const [h, m] = s.split(':').map(Number);
  return mod((h % 12) * 60 + m, DAY);
}

/** Where the hands start for a question: 12:00, or 6:00 when the answer is 12:00. */
export const startFor = (answer: string) => (parseTime(answer) === 0 ? 360 : 0);

/** Fluent: setting a clock takes a few drags. */
export const FLUENCY_MS = 9000;
