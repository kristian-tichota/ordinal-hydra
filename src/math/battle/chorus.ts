import Decimal from "break_eternity.js";
import { type Ord, finiteValue, fund, isSucc, isZero, pred } from "../ordinal";
import { CUT_WALK, EXACT_INT, type Strength, dropTail, rootNecksOrd } from "./core";
import { floorSum, slow } from "./hardy";

function ordKey(a: Ord): string {
  let out = "";
  for (const t of a) out += `${t.coef}(${ordKey(t.exp)})`;
  return out;
}

const DEPTH_TOP = 8;
const DEPTH_EXACT = 64;
const DEPTH_PANELS = 4;
const DEPTH_LOOP = 2048;
const DEPTH_SMALL = 1e6;
const DEPTH_BUDGET = 400;

export function chorusDepthRange(exp: Ord, lo: number, count: number, divisor: number, pulse: boolean, torch: boolean): Decimal {
  if (count <= 0) return new Decimal(0);
  if (isZero(exp)) return new Decimal(count);
  const div = divisor * (pulse ? 2 : 1);
  const heal = pulse ? 1 : 0;
  const memo = new Map<string, Decimal>();
  let budget = DEPTH_BUDGET;
  const seared = (e: Ord, r: number): Decimal => {
    let total = new Decimal(1);
    let cur = e;
    for (let steps = 0; !isZero(cur); steps++) {
      if (isSucc(cur)) {
        const k = cur[cur.length - 1].coef;
        total = total.add(k);
        cur = dropTail(cur, k);
      } else if (r <= 0) return total.sub(1).add(heal);
      else if (steps > CUT_WALK) return total.add(slow(cur, r));
      else {
        total = total.add(heal);
        cur = fund(cur, r);
      }
    }
    return total;
  };
  const prefix = (y: number): number => {
    const q = Math.floor(y / div);
    return (q * (q - 1) * div) / 2 + q * (y - q * div);
  };
  const square = (x: number): number => {
    const r = Math.floor((x + 1) / div);
    return r <= 0 ? heal : heal * (1 + r) + prefix(x + 1 + r) - prefix(x + 1);
  };
  const blows = (e: Ord, x: number): Decimal => {
    if (isZero(e)) return new Decimal(1);
    const r = Math.floor((x + 1) / div);
    if (torch) return seared(e, r);
    if (r <= 0) return new Decimal(heal);
    const k = finiteValue(e);
    if (k === 1) return new Decimal(heal + r);
    if (k === 2) return x < DEPTH_SMALL ? new Decimal(square(x)) : floorSum(new Decimal(x + 1), new Decimal(r), div).add(heal * (1 + r));
    const key = `${ordKey(e)}:${x}`;
    const hit = memo.get(key);
    if (hit) return hit;
    const floor = slow([{ exp: e, coef: 1 }], r);
    let out: Decimal;
    if (--budget < 0 || floor.gt(EXACT_INT)) out = floor;
    else if (isSucc(e)) out = range(pred(e), x, r).add(heal);
    else out = blows(fund(e, r), x).add(heal);
    memo.set(key, out);
    return out;
  };
  const range = (e: Ord, start: number, cnt: number): Decimal => {
    if (cnt <= 0) return new Decimal(0);
    const k = finiteValue(e);
    if (k !== null && (torch || k === 0)) return new Decimal(cnt * (k + 1));
    if (k === 1) return floorSum(new Decimal(start + 1), new Decimal(cnt), div).add(heal * cnt);
    if (k === 2 && cnt <= DEPTH_LOOP && start + cnt < DEPTH_SMALL) {
      let sum = 0;
      for (let j = 0; j < cnt; j++) sum += square(start + j);
      return new Decimal(sum);
    }
    if (cnt <= DEPTH_EXACT) {
      let sum = new Decimal(0);
      for (let j = 0; j < cnt; j++) sum = sum.add(blows(e, start + j));
      return sum;
    }
    let sum = new Decimal(0);
    const top = cnt - DEPTH_TOP;
    for (let d = DEPTH_TOP; d > 0; d--) sum = sum.add(blows(e, start + cnt - d));
    const h = (top - 1) / DEPTH_PANELS;
    let area = new Decimal(0);
    for (let i = 0; i <= DEPTH_PANELS; i++) area = area.add(blows(e, start + Math.round(i * h)).mul(i === 0 || i === DEPTH_PANELS ? 1 : i % 2 === 1 ? 4 : 2));
    return sum.add(area.mul(h / 3)).add(blows(e, start).add(blows(e, start + top - 1)).div(2)).floor();
  };
  return range(exp, lo, count);
}

export function evalChorusDepthFirst(alpha: Ord, divisor: number, pulse: boolean, torch: boolean, startN: number): Strength {
  let sum = new Decimal(startN);
  let bg = rootNecksOrd(alpha);
  for (let i = alpha.length - 1; i >= 0; i--) {
    const t = alpha[i];
    bg -= t.coef;
    sum = sum.add(chorusDepthRange(t.exp, bg, t.coef, divisor, pulse, torch));
  }
  return { kind: "num", mag: sum };
}
