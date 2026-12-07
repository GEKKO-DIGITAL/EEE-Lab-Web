/**
 * Pure state for cursor-based "page N of results" navigation. The API only
 * hands out a cursor for the NEXT page, so we remember the cursor that opened
 * every page we visited; going back is then free and never re-walks the list.
 */
export type PagerState = {
  /** Identifies the filters + page size this state belongs to. */
  key: string;
  index: number;
  /** cursors[i] is the cursor that loads page i (page 0 uses null). */
  cursors: (string | null)[];
};

export const freshPager = (key: string): PagerState => ({ key, index: 0, cursors: [null] });

/** The state for `key`; anything recorded for other filters/sizes is dropped. */
export const pagerFor = (state: PagerState, key: string): PagerState =>
  state.key === key ? state : freshPager(key);

export function advancePager(state: PagerState, nextCursor: string | null): PagerState {
  if (!nextCursor) return state;
  return {
    ...state,
    index: state.index + 1,
    cursors: [...state.cursors.slice(0, state.index + 1), nextCursor],
  };
}

export function retreatPager(state: PagerState): PagerState {
  return state.index === 0 ? state : { ...state, index: state.index - 1 };
}

/** "11–20" style label for the rows on screen (empty when there are none). */
export function rangeLabel(index: number, pageSize: number, count: number): string {
  if (count <= 0) return "";
  const from = index * pageSize + 1;
  const to = index * pageSize + count;
  return from === to ? String(from) : `${from}\u2013${to}`;
}
