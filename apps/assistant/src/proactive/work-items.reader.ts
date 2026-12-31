/**
 * A number the source gave, or the fact that it gave none. There is no way to
 * spell "did not answer" as 0.
 */
export type Count =
  | {
      known: true;
      value: number;
      /** False when rows are missing and `value` is still a true lower bound. */
      complete: boolean;
    }
  | { known: false };

export interface DayNumbers {
  /** Cards whose last change of the day left them finished. */
  finished: Count;
  /** Cards that left «finished» during the day and did not come back to it. */
  returned: Count;
  created: Count;
  /** Current state at the moment of the read, not of the day. */
  inProgress: Count;
  review: Count;
  /** `finished` by Muneral project id. */
  finishedByProject: ReadonlyMap<string, number>;
}

/** Half-open: `start` belongs to the day, `end` does not. */
export interface DayWindow {
  start: Date;
  end: Date;
}

export interface IWorkItemsReader {
  readDay(window: DayWindow): Promise<DayNumbers>;
}

export const WORK_ITEMS_READER = Symbol.for('WORK_ITEMS_READER');
