import { type Hy, PORTAL_IN, PORTAL_OUT, hasPortal, maxLabel, parse } from "../../math/cut";
import { type Goal, OVERGROWN, type Pos, bareCount, met, moves, neckCount, owed, play, posKey, slain, total, wonPos } from "./position";

function toZero(p: Pos): number {
  if (p.n === 0) return 0;
  if (p.frozen || !p.hydra2) return Infinity;
  const avail = p.loose2 + bareCount(p.hydra2);
  if (avail >= p.n) return p.n;
  if (neckCount(p.hydra2) === 0) return Infinity;
  return p.n + (p.brand > 0 ? 0 : 1);
}

function minToZeroLeaf(u: Hy): number {
  if (u.kids.length === 0) return u.label;
  let clearKids = 0;
  for (const c of u.kids) clearKids += minDeleteZero(c);
  return clearKids + u.label;
}

function minDeleteZero(u: Hy): number {
  if (u.kids.length === 0) return u.label + 1;
  let best = Infinity;
  for (const c of u.kids) {
    const v = minToZeroLeaf(c);
    if (v < best) best = v;
  }
  return best + 1;
}

function minClearTreeZero(root: Hy): number {
  let sum = 0;
  for (const neck of root.kids) {
    if (neck.kids.length === 0) continue;
    let best = Infinity;
    let all = 0;
    for (const c of neck.kids) {
      const v = minToZeroLeaf(c) + 1;
      if (v < best) best = v;
      all += minDeleteZero(c);
    }
    sum += Math.min(best, all);
  }
  return sum;
}

function countAtLeast(h: Hy, label: number): number {
  let c = h.label >= label ? 1 : 0;
  for (const k of h.kids) c += countAtLeast(k, label);
  return c;
}

function maxKidsOfLabel(h: Hy, label: number): number {
  let m = h.label === label ? h.kids.length : 0;
  for (const k of h.kids) m = Math.max(m, maxKidsOfLabel(k, label));
  return m;
}

function heightOf(h: Hy): number {
  let m = 0;
  for (const k of h.kids) {
    const v = 1 + heightOf(k);
    if (v > m) m = v;
  }
  return m;
}

function maxChildHeightOfLabel(h: Hy, label: number): number {
  let m = 0;
  if (h.label === label) for (const k of h.kids) m = Math.max(m, heightOf(k));
  for (const k of h.kids) m = Math.max(m, maxChildHeightOfLabel(k, label));
  return m;
}

function minShrinkZero(u: Hy, maxH: number): number {
  if (u.kids.length === 0 || u.portal === PORTAL_IN) return 0;
  let sum = 0;
  if (maxH === 0) {
    for (const c of u.kids) sum += minDeleteZero(c);
    return sum;
  }
  for (const c of u.kids) sum += Math.min(minDeleteZero(c), minShrinkZero(c, maxH - 1));
  return sum;
}

function findUniqueLabelCuts(h: Hy, minLabel: number, maxKids: number, maxChildH: number): number {
  if (h.label >= minLabel) {
    if (h.portal === PORTAL_IN) return 0;
    let base = 0;
    const deltas: number[] = [];
    for (const c of h.kids) {
      const del = minDeleteZero(c);
      const keep = minShrinkZero(c, maxChildH);
      if (keep < del) {
        base += keep;
        deltas.push(del - keep);
      } else base += del;
    }
    if (deltas.length > maxKids) {
      deltas.sort((a, b) => a - b);
      for (let i = 0; i < deltas.length - maxKids; i++) base += deltas[i]!;
    }
    return base;
  }
  for (const k of h.kids) {
    const r = findUniqueLabelCuts(k, minLabel, maxKids, maxChildH);
    if (r >= 0) return r;
  }
  return -1;
}

function canWarpLabel(h: Hy, minLabel: number): boolean {
  if (h.portal === PORTAL_IN) {
    for (const c of h.kids) {
      if (c.kids.length > 0 && maxLabel(c) >= minLabel) return true;
    }
  }
  for (const k of h.kids) if (canWarpLabel(k, minLabel)) return true;
  return false;
}

/** Returns whether clicks cannot clear the nodes above the root necks; a cut at n = 0 clears several. */
const beyond = (p: Pos, clicks: number): boolean => {
  if (owed(p) <= clicks) return false;
  const tz = toZero(p);
  if (tz >= clicks) return true;
  if (!hasPortal(p.hydra, PORTAL_IN) && tz + minClearTreeZero(p.hydra) > clicks) return true;
  return false;
};

/** Returns whether the count can still meet the goal; past n = 0 every `+` root neck adds one. */
function feasible(p: Pos, goal: Goal): boolean {
  if (goal.kind === "least") return true;
  if (p.n === 0 || (p.hydra2 !== null && !p.frozen)) return true;
  return total(p) + neckCount(p.hydra) <= goal.count;
}

/** Returns, memoized per position and clicks, whether some move leads to a win. */
function anyMove(cur: Pos, k: number, goal: Goal, memo: Map<string, boolean>, search: (next: Pos, k: number) => boolean): boolean {
  const key = `${posKey(cur)}|${k}`;
  const hit = memo.get(key);
  if (hit !== undefined) return hit;
  let win = false;
  for (const m of moves(cur, goal)) {
    if (search(play(cur, m), k - 1)) {
      win = true;
      break;
    }
  }
  memo.set(key, win);
  return win;
}

/** Returns whether clicks suffice to meet the goal. */
export function solvable(p: Pos, clicks: number, goal: Goal, memo = new Map<string, boolean>()): boolean {
  if (goal.kind === "shape") {
    const tA = parse(goal.target!.slice(2, -1) || "");
    const tB = goal.target2 ? parse(goal.target2.slice(2, -1) || "") : null;
    const reqMaxA = maxLabel(tA);
    const reqMax = Math.max(reqMaxA, tB ? maxLabel(tB) : 0);
    const tgtNodes = tA.size - 1 + (tB ? tB.size - 1 : 0);
    const tgtBareA = bareCount(tA);
    const tgtRootKidsA = tA.kids.length;
    const emptyB = tB !== null && tB.kids.length === 0;
    const tgtMaxKidsReq = reqMaxA > 0 ? maxKidsOfLabel(tA, reqMaxA) : 0;
    const tgtMaxChildH = reqMaxA > 0 ? maxChildHeightOfLabel(tA, reqMaxA) : 0;
    const search = (cur: Pos, k: number): boolean => {
      if (wonPos(cur, goal)) return true;
      if (k === 0 || owed(cur) > OVERGROWN) return false;
      const needB =
        emptyB && cur.hydra2
          ? cur.loose2 + (hasPortal(cur.hydra2, PORTAL_IN) ? cur.hydra2.kids.length : bareCount(cur.hydra2) + minClearTreeZero(cur.hydra2))
          : 0;
      let needA = Math.max(0, cur.loose - tgtBareA, cur.loose + cur.hydra.kids.length - tgtRootKidsA);
      if (reqMax > 0) {
        const cA = countAtLeast(cur.hydra, reqMaxA);
        const canIn = cur.hydra2 !== null && hasPortal(cur.hydra, PORTAL_OUT) && canWarpLabel(cur.hydra2, reqMaxA);
        if (reqMaxA > 0 && cA === 0 && !canIn) return false;
        if (reqMaxA > 0 && cA === 1 && !canIn) {
          const ex = findUniqueLabelCuts(cur.hydra, reqMaxA, tgtMaxKidsReq, tgtMaxChildH);
          if (ex > 0) needA += ex;
        }
      }
      if (needA + needB > k) return false;
      const tz = toZero(cur);
      const curNodes = cur.hydra.size - 1 + cur.loose + (cur.hydra2 ? cur.hydra2.size - 1 + cur.loose2 : 0);
      if (curNodes - tgtNodes > k) {
        if (tz >= k) return false;
        if (Math.max(tz + 1, Math.max(tz, needB) + needA) > k) return false;
      }
      return anyMove(cur, k, goal, memo, search);
    };
    return search(p, clicks);
  }
  const search = (cur: Pos, k: number): boolean => {
    if (slain(cur)) return met(goal, total(cur));
    if (k === 0 || owed(cur) > OVERGROWN || beyond(cur, k) || !feasible(cur, goal)) return false;
    return anyMove(cur, k, goal, memo, search);
  };
  return search(p, clicks);
}

/** Returns whether the solver forces the goal within its clicks against an alternating spoiler. */
export function forced(p: Pos, clicks: number, goal: Goal, mine: boolean, memo = new Map<string, boolean>()): boolean {
  if (slain(p)) return met(goal, total(p));
  if (!feasible(p, goal) || (mine && clicks === 0) || beyond(p, 2 * clicks + 1)) return false;
  const key = `${posKey(p)}|${clicks}|${mine ? 1 : 0}`;
  const hit = memo.get(key);
  if (hit !== undefined) return hit;
  let win = !mine;
  for (const m of moves(p, goal)) {
    if (forced(play(p, m), mine ? clicks - 1 : clicks, goal, !mine, memo) === mine) {
      win = mine;
      break;
    }
  }
  memo.set(key, win);
  return win;
}

/** Returns a random solver's win chance against a spoiler that minimises it. */
export function chance(p: Pos, clicks: number, goal: Goal, mine: boolean, memo: Map<string, number>): number {
  if (slain(p)) return met(goal, total(p)) ? 1 : 0;
  if (!feasible(p, goal) || (mine && clicks === 0) || beyond(p, 2 * clicks + 1)) return 0;
  const key = `${posKey(p)}|${clicks}|${mine ? 1 : 0}`;
  const hit = memo.get(key);
  if (hit !== undefined) return hit;
  const list = moves(p, goal);
  let v = mine ? 0 : 1;
  for (const m of list) {
    const x = chance(play(p, m), mine ? clicks - 1 : clicks, goal, !mine, memo);
    v = mine ? v + x / list.length : Math.min(v, x);
  }
  memo.set(key, v);
  return v;
}
