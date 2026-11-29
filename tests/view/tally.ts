import { type Ord, type Term, fund, nat, natSum } from "../../src/math/ordinal";
import type { Pen } from "../../src/view/duel/pen";
import type { Fronds } from "../../src/view/frond";

export const neck = (heads: number, coef: number): Term => ({ exp: nat(heads), coef });

/** Counts and keeps what a frond hydra draws. */
export class Tally implements Pen {
  calls = 0;
  bad = 0;
  heads: number[][] = [];
  lines: number[][] = [];
  strokes: number[][] = [];

  line(...v: number[]): void {
    this.lines.push(v);
    this.note(v);
  }

  disc(...v: number[]): void {
    this.note(v);
  }

  head(...v: number[]): void {
    this.heads.push(v);
    this.note(v);
  }

  stroke(...v: number[]): void {
    this.strokes.push(v);
    this.note(v);
  }

  private note(v: number[]): void {
    this.calls++;
    if (v.some((x) => !Number.isFinite(x))) this.bad++;
  }
}

export function drawn(fronds: Fronds, t: number): Tally {
  const pen = new Tally();
  fronds.step(1 / 60, t);
  fronds.draw(pen, t);
  return pen;
}

/** Returns the hydra after one cut of its smallest neck with r copies regrown. */
export function cutOnce(ord: Ord, r: number): Ord {
  const last = ord[ord.length - 1];
  const rest = last.coef > 1 ? [...ord.slice(0, -1), { exp: last.exp, coef: last.coef - 1 }] : ord.slice(0, -1);
  return last.exp.length === 0 ? rest : natSum(rest, fund([{ exp: last.exp, coef: 1 }], r));
}
