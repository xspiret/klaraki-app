import type { Tree } from './types';

const DAY = 86400000;
/** Calendar days, so the count changes at midnight and never drifts with clocks or time zones. */
const day = (iso: string) => { const [y, m, d] = iso.slice(0, 10).split('-').map(Number); return Date.UTC(y, m - 1, d); };
export const todayUtc = (now = new Date()) => Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());

export type Term = { together: number; left: number | null; total: number | null; progress: number; state: 'open' | 'active' | 'ending' | 'ended' };

export function termOf(tree: Pick<Tree, 'adopted_on' | 'term_ends_on'>, now = new Date()): Term {
  const today = todayUtc(now), start = day(tree.adopted_on);
  const together = Math.max(0, Math.round((today - start) / DAY));
  if (!tree.term_ends_on) return { together, left: null, total: null, progress: 0, state: 'open' };
  const end = day(tree.term_ends_on);
  const total = Math.max(1, Math.round((end - start) / DAY));
  const left = Math.round((end - today) / DAY);
  return { together, left: Math.max(0, left), total, progress: Math.min(1, together / total), state: left < 0 ? 'ended' : left <= 90 ? 'ending' : 'active' };
}
