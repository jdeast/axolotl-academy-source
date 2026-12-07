// Learning engine contracts, shared by every learn module. See docs/MODULES.md (number-reef) and docs/EVIDENCE.md.

/** One fact or question in a deck (content/facts/*.json). */
export interface Item {
  id: string;
  /** What the child sees, e.g. "7 × 8". */
  prompt: string;
  /** The single correct answer, compared as text after trimming. */
  answer: string;
  /** Visual model shown at intro and after an error, e.g. { kind: 'array', rows: 7, cols: 8 }. */
  model?: { kind: string; [k: string]: unknown };
  /** Strategy hint shown at intro, e.g. "Double 7 × 4". */
  hint?: string;
  /** Introduction group, e.g. "x2", "squares". Items unlock group by group. */
  group: string;
}

export interface Deck {
  id: string;
  title: string;
  /** Groups in the order they are introduced. */
  groups: string[];
  items: Item[];
  /**
   * Ask unseen items cold, at random from the whole deck, instead of introducing them in group order. One she
   * answers skips the lessons; one she misses is taught as usual. For decks an older child may largely know already.
   */
  checkUnseen?: boolean;
  /** Like checkUnseen, for these groups only: their unseen items are asked cold, the rest introduced in order. */
  checkGroups?: string[];
  /** Youngest age each group suits, for placing a child by age (placement.ts). Groups not listed suit any age. */
  groupAges?: Record<string, number>;
  /**
   * Time allowed to work an answer out, beyond typing it, before it counts as fluent (default RECALL_ALLOWANCE_MS).
   * Larger for decks that take a few steps, such as 2-digit × 1-digit.
   */
  recallMs?: number;
}

/**
 * 0 new, 1 intro, 2 accurate, 3 fluent, 4 maintained.
 * See MODULES.md "Item stages" for promotion rules (implemented in L-02).
 */
export type Stage = 0 | 1 | 2 | 3 | 4;

export interface ItemState {
  itemId: string;
  stage: Stage;
  /** Epoch ms when next due for review; 0 = due now. */
  dueAt: number;
  /** Current review interval in days (stage 4). */
  intervalDays: number;
  lastLatencyMs: number | null;
  /** Correct answers in a row. */
  streak: number;
  /** Distinct sessions that contributed to the current streak. */
  streakSessions: number;
  /** Session of the most recent trial, to count streakSessions. */
  lastSessionId: string | null;
  /** Total trials and misses, for the dashboard. */
  seen: number;
  missed: number;
}

/** 'parent': she read it aloud and a grown-up judged it (Sound Shore, with a grown-up). */
export type InputMode = 'keypad' | 'choice' | 'speech' | 'drag' | 'parent';

/** Why the item was asked in this slot. */
/** 'sprint': a timed, optional round on fluent facts; logged, but never moves an item's schedule. */
export type TrialKind = 'intro' | 'practice' | 'review' | 'retry' | 'sprint' | 'check';

/** One answered question. Append-only: never edited or deleted. */
export interface Trial {
  itemId: string;
  /** Epoch ms when the answer was submitted. */
  ts: number;
  sessionId: string;
  correct: boolean;
  /** Prompt shown to answer submitted. Measured silently (EVIDENCE.md principle 7). */
  latencyMs: number;
  inputMode: InputMode;
  kind: TrialKind;
  /** What the child answered; feeds error-based distractors later. */
  given: string;
}
