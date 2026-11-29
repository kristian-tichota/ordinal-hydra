import { TAU, wrap } from "../ease";
import { ARROWHEAD, BARE, type Figure, UP } from "./figure";

const PAIRS = 8192;
const WIDE = 1e3;

/** Pairs the necks of two figures in angular order, group by group. */
export class Pairs {
  protected from!: Figure;
  protected to!: Figure;
  protected n = 0;
  /** Per pair: its node in each figure, and whether it stands for that tip. */
  protected readonly an = new Int16Array(PAIRS);
  protected readonly bn = new Int16Array(PAIRS);
  protected readonly av = new Uint8Array(PAIRS);
  protected readonly bv = new Uint8Array(PAIRS);
  /** Per pair: the node whose necks hang on it in each figure, or -1. */
  protected readonly ak = new Int16Array(PAIRS);
  protected readonly bk = new Int16Array(PAIRS);
  protected readonly ca = new Uint8Array(PAIRS);
  protected readonly cb = new Uint8Array(PAIRS);
  protected readonly up = new Int16Array(PAIRS);
  protected readonly depth = new Uint8Array(PAIRS);
  /** Per pair: 1 folds onto its lead pair early, 2 unfolds from it late. */
  protected readonly extra = new Uint8Array(PAIRS);
  protected readonly lead = new Int16Array(PAIRS);
  /** Per folding pair: its place among its group, from 0 beside the lead to 1. */
  protected readonly far = new Float32Array(PAIRS);
  /** Per pair: queue member folding (1) or unfolding (2), or a rigid part (3, 4). */
  protected readonly shade = new Uint8Array(PAIRS);
  private readonly src = new Int16Array(PAIRS);
  private readonly headA = new Int16Array(PAIRS + 1);
  private readonly headB = new Int16Array(PAIRS + 1);
  protected readonly node = new Int16Array(PAIRS);
  protected readonly turned = new Float64Array(PAIRS);
  protected readonly reach = new Float64Array(PAIRS);
  protected readonly lenA = new Float64Array(PAIRS);
  protected readonly lenB = new Float64Array(PAIRS);
  protected readonly relA = new Float64Array(PAIRS);
  protected readonly relB = new Float64Array(PAIRS);
  private readonly da = new Float64Array(PAIRS);
  private readonly db = new Float64Array(PAIRS);
  protected readonly turnA = new Float64Array(PAIRS);
  protected readonly turnB = new Float64Array(PAIRS);
  protected readonly px = new Float64Array(PAIRS);
  protected readonly py = new Float64Array(PAIRS);
  protected readonly pd = new Float64Array(PAIRS);
  /** Per pair this frame: the share of its looks that has changed, and its opacity. */
  protected readonly pe = new Float32Array(PAIRS);
  protected readonly pw = new Float32Array(PAIRS);
  protected readonly groupAt = new Int16Array(PAIRS);
  protected readonly groupTo = new Int16Array(PAIRS);
  protected readonly groupKind = new Uint8Array(PAIRS);
  protected groups = 0;
  private readonly poolA = new Int16Array(PAIRS);
  private readonly poolB = new Int16Array(PAIRS);
  private readonly tipA = new Uint8Array(PAIRS);
  private readonly tipB = new Uint8Array(PAIRS);
  private readonly ownA = new Int16Array(PAIRS);
  private readonly ownB = new Int16Array(PAIRS);
  private readonly records = [this.an, this.bn, this.av, this.bv, this.ak, this.bk, this.ca, this.cb, this.up, this.far, this.src];

  protected pair(a: number, tipA: number, b: number, tipB: number, parent: number): number {
    const m = this.n;
    if (m >= PAIRS) return -1;
    this.n++;
    this.an[m] = a;
    this.bn[m] = b;
    this.av[m] = tipA;
    this.bv[m] = tipB;
    this.ak[m] = tipA ? -1 : a;
    this.bk[m] = tipB ? -1 : b;
    this.ca[m] = tipA && a === 0 ? BARE : this.from.cap[a];
    this.cb[m] = tipB && b === 0 ? BARE : this.to.cap[b];
    this.up[m] = parent;
    this.depth[m] = parent < 0 ? 0 : Math.min(255, this.depth[parent] + 1);
    this.extra[m] = 0;
    this.lead[m] = -1;
    this.far[m] = 1;
    this.shade[m] = parent < 0 || this.shade[parent] === 0 ? 0 : 4 - (this.shade[parent] & 1);
    return m;
  }

  protected group(at: number, to: number, kind: number): void {
    if (this.groups >= PAIRS) return;
    this.groupAt[this.groups] = at;
    this.groupTo[this.groups] = to;
    this.groupKind[this.groups++] = kind;
  }

  /** Pairs the necks under one group; kind names the figure whose node the group shares. */
  protected match(at: number, to: number, kind: number): void {
    const { from, to: goal, poolA, poolB, tipA, tipB, ownA, ownB } = this;
    let na = 0;
    let nb = 0;
    let real = false;
    for (let m = at; m < to; m++) {
      if (kind !== 1 || m === at) {
        const k = this.ak[m];
        const c = k < 0 ? 0 : from.necks(k);
        real ||= c > 0;
        for (let j = 0; j < Math.max(1, c) && na < PAIRS; j++, na++) {
          poolA[na] = c > 0 ? from.kids[from.kidAt[k] + j] : this.an[m];
          tipA[na] = c > 0 ? 0 : 1;
          ownA[na] = m;
        }
      }
      if (kind !== 2 || m === at) {
        const k = this.bk[m];
        const c = k < 0 ? 0 : goal.necks(k);
        real ||= c > 0;
        for (let j = 0; j < Math.max(1, c) && nb < PAIRS; j++, nb++) {
          poolB[nb] = c > 0 ? goal.kids[goal.kidAt[k] + j] : this.bn[m];
          tipB[nb] = c > 0 ? 0 : 1;
          ownB[nb] = m;
        }
      }
    }
    if (!real) return;
    for (let i = 0; i < na; i++) if (tipA[i]) for (let m = kind === 1 ? at : ownA[i]; m < (kind === 1 ? to : ownA[i] + 1); m++) if (m > 0) this.ca[m] = BARE;
    for (let j = 0; j < nb; j++) if (tipB[j]) for (let m = kind === 2 ? at : ownB[j]; m < (kind === 2 ? to : ownB[j] + 1); m++) if (m > 0) this.cb[m] = BARE;
    const { headA, headB } = this;
    let ha = 0;
    let hb = 0;
    for (let i = 0; i < na; i++) if (tipA[i] || !from.tails[poolA[i]]) headA[ha++] = i;
    for (let j = 0; j < nb; j++) if (tipB[j] || !goal.tails[poolB[j]]) headB[hb++] = j;
    headA[ha] = na;
    headB[hb] = nb;
    const wide = ha >= hb;
    const count = wide ? ha : hb;
    const few = wide ? hb : ha;
    for (let c = 0; c < count; ) {
      const shared = Math.floor((c * few) / count);
      let k = 1;
      while (c + k < count && Math.floor(((c + k) * few) / count) === shared) k++;
      this.bunch(kind, wide, shared, c, k);
      c += k;
    }
  }

  /** Pairs k necks or queues with the queue they share; unpaired members become clones. */
  private bunch(kind: number, wide: boolean, shared: number, first: number, k: number): void {
    const { poolA, poolB, tipA, tipB, ownA, ownB } = this;
    const own = wide ? this.headB : this.headA;
    const other = wide ? this.headA : this.headB;
    const s0 = own[shared];
    const size = own[shared + 1] - s0;
    const loose = wide ? tipB[s0] === 1 && poolB[s0] === 0 : tipA[s0] === 1 && poolA[s0] === 0;
    const start = this.n;
    let run = start;
    let last = 0;
    for (let c = 0; c < k; c++) {
      const member = k <= size ? c : Math.floor((c * size) / k);
      const i = wide ? other[first + c] : s0 + member;
      const j = wide ? s0 + member : other[first + c];
      const m = this.pair(poolA[i], tipA[i], poolB[j], tipB[j], kind === 1 ? ownB[j] : ownA[i]);
      if (m < 0) return;
      this.src[m] = first + c;
      if (member !== last) {
        this.fold(run, m, wide, loose);
        run = m;
        last = member;
      }
    }
    this.fold(run, this.n, wide, loose);
    const end = this.n;
    if (k < size) this.clones(end - 1, s0 + k, s0 + size, wide);
    for (let m = start; m < end; m++) {
      const q = this.src[m];
      if (other[q + 1] - other[q] > 1) this.clones(m, other[q] + 1, other[q + 1], !wide);
    }
  }

  /** Pairs queue members at..to of one figure with the other node of pair lead. */
  private clones(lead: number, at: number, to: number, second: boolean): void {
    const start = this.n;
    for (let p = at; p < to; p++) {
      const m = second ? this.pair(this.an[lead], this.av[lead], this.poolB[p], 0, this.up[lead]) : this.pair(this.poolA[p], 0, this.bn[lead], this.bv[lead], this.up[lead]);
      if (m < 0) break;
      if (second) this.ak[m] = this.ak[lead];
      else this.bk[m] = this.bk[lead];
      this.extra[m] = this.shade[m] = second ? 2 : 1;
      this.lead[m] = lead;
      this.far[m] = (p - at + 1) / (to - at);
    }
    if (this.n > start) this.group(start, this.n, second ? 1 : 2);
  }

  /** Closes a run that shares a node: its least-turning or widest pair leads the rest. */
  private fold(at: number, to: number, wide: boolean, loose: boolean): void {
    this.group(at, to, wide ? 2 : 1);
    if (to - at < 2 || loose) return;
    let lead = at;
    let least = Infinity;
    for (let m = at; m < to; m++) {
      const turn = Math.abs(wrap(this.from.dir[this.an[m]] - this.to.dir[this.bn[m]]));
      const cost = wide ? turn : turn / TAU - this.to.width[this.bn[m]] + (this.extra[this.up[m]] === 2 ? WIDE : 0);
      if (cost < least) {
        least = cost;
        lead = m;
      }
    }
    const span = Math.max(lead - at, to - 1 - lead);
    for (let m = at; m < to; m++) {
      this.far[m] = Math.abs(m - lead) / span;
      this.extra[m] = wide ? 1 : 2;
      this.lead[m] = at;
    }
    this.swap(at, lead);
    this.extra[at] = 0;
    this.lead[at] = -1;
  }

  private swap(i: number, j: number): void {
    if (i === j) return;
    for (const list of this.records) {
      const v = list[i];
      list[i] = list[j];
      list[j] = v;
    }
  }

  /** Sets the length and the turn of every pair at both ends of the change. */
  protected measure(): void {
    const { from, to, n, an, bn, av, bv, up, da, db } = this;
    da[0] = db[0] = UP;
    this.lenA[0] = this.lenB[0] = 0;
    for (let m = 1; m < n; m++) {
      const p = up[m];
      const a = an[m];
      const b = bn[m];
      this.lenA[m] = av[m] ? 0 : from.len[a];
      this.lenB[m] = bv[m] ? 0 : to.len[b];
      da[m] = av[m] ? da[p] : from.dir[a];
      db[m] = bv[m] ? db[p] : to.dir[b];
      if (av[m] && a === 0) da[m] = da[p] + wrap(db[m] - db[p]);
      if (bv[m] && b === 0) db[m] = db[p] + wrap(da[m] - da[p]);
      this.relA[m] = wrap(da[m] - da[p]);
      this.relB[m] = wrap(db[m] - db[p]);
      this.turnA[m] = this.ca[m] === ARROWHEAD ? wrap(from.turn[a] - da[m]) : 0;
      this.turnB[m] = this.cb[m] === ARROWHEAD ? wrap(to.turn[b] - db[m]) : 0;
    }
  }
}
