import Decimal from "break_eternity.js";
import { hasPerk } from "../game/arena";
import { watchCleared } from "../game/cleared";
import { boostRate } from "../game/collapse";
import { clockSpeed, has, inVerse, milestone, singLevel } from "../game/rules";
import type { State } from "../game/state";
import { RESET } from "../game/tree";
import { log10Of } from "../math/magnitude";
import { setClass, setTitle } from "./dom";
import { RESET_NAME } from "./format";
import { hasLiveTip } from "./popover";

/** Resets per real second from which automation counts as a fast loop. */
const LOOP_RESETS = 2;
/** Real milliseconds over which resets are counted. */
const RESET_SPAN_MS = 1000;
/** The Booster upgrade that buys the Markup autobuyer. */
const MARKUP_AUTOBUYER = 3;
/** Sluggish Milestones that unlock Tier 3 autoprestigers and automatic Collapse. */
const TIER3_MILESTONE = 12;
const AUTO_COLLAPSE_MILESTONE = 1.5;
/** Resets per real second that keep a reset depth on once it is on. */
const DEPTH_STAY = 1;
/** Real milliseconds a loop lasts past its last fast second. */
const LOOP_LINGER_MS = 1500;
/** Real milliseconds a held peak waits unmet before it falls to the best value since. */
export const FALL_MS = 15000;
/** Collapses per real second that show the Collapse rate, and below which it hides. */
const COLLAPSE_SHOW = 1;
const COLLAPSE_HIDE = 0.3;
/** Real milliseconds over which Collapses are counted. */
const COLLAPSE_SPAN_MS = 3000;
/** Factor Boosts per real second that show the Factor Boost rate, and below which it hides. */
const BOOST_SHOW = 1;
const BOOST_HIDE = 0.5;
/** Seconds over which a shown rate eases toward the measured one, in log space. */
const RATE_TAU = 0.6;
/** Samples kept per counted total, at most one per RECORD_MS. */
const RING = 64;
const RECORD_MS = 60;
/** Largest Booster upgrade id that holds its peak; higher ids show live. */
const UPGRADE_IDS = 128;

/** Events per real second over a trailing span, from a running total. */
export class Rate {
  private readonly at = new Float64Array(RING);
  private readonly total = new Float64Array(RING);
  private n = 0;

  constructor(private readonly span: number) {}

  /** Records the running total at real time now and returns the rate over the span. */
  see(total: number, now: number): number {
    const last = (this.n - 1) % RING;
    if (this.n > 0 && (total < this.total[last] || now < this.at[last])) this.n = 0;
    if (this.n === 0 || now - this.at[(this.n - 1) % RING] >= RECORD_MS) {
      const i = this.n++ % RING;
      this.at[i] = now;
      this.total[i] = total;
    }
    let base = this.n - 1;
    for (let k = this.n - 2; k >= Math.max(0, this.n - RING); k--) {
      base = k;
      if (now - this.at[k % RING] >= this.span) break;
    }
    const dt = Math.max(now - this.at[base % RING], this.span);
    return ((total - this.total[base % RING]) * 1000) / dt;
  }
}

/** A run value held at its peak while a loop cycles it: it rises at once and falls to the best value since only after FALL_MS unmet. */
export class Peak {
  value = 0;
  private at = 0;
  private below = -Infinity;

  /** Takes the live value; outside a loop the peak follows it. */
  see(v: number, now: number, loop: boolean): number {
    if (!loop || !(v < this.value)) {
      this.value = v;
      this.at = now;
      this.below = -Infinity;
      return v;
    }
    if (v > this.below) this.below = v;
    if (now - this.at >= FALL_MS) {
      this.value = this.below;
      this.at = now;
      this.below = -Infinity;
    }
    return this.value;
  }
}

/** A Peak of a Decimal, compared in log space and copied into owned Decimals. */
class BigPeak {
  readonly value = new Decimal(0);
  private readonly below = new Decimal(0);
  private rank = -Infinity;
  private belowRank = -Infinity;
  private at = 0;

  see(v: Decimal, now: number, loop: boolean): Decimal {
    const r = log10Of(v);
    if (!loop || !(r < this.rank)) {
      this.value.fromDecimal(v);
      this.rank = r;
      this.at = now;
      this.belowRank = -Infinity;
      return this.value;
    }
    if (r > this.belowRank) {
      this.below.fromDecimal(v);
      this.belowRank = r;
    }
    if (now - this.at >= FALL_MS) {
      this.value.fromDecimal(this.below);
      this.rank = this.belowRank;
      this.at = now;
      this.belowRank = -Infinity;
    }
    return this.value;
  }
}

/** Peaks of a list of counts: its length and each entry. */
class ListPeak {
  readonly value: number[] = [];
  private readonly length = new Peak();
  private readonly items: Peak[] = [];

  see(list: readonly number[], now: number, loop: boolean): number[] {
    const n = this.length.see(list.length, now, loop);
    while (this.items.length < Math.max(n, list.length)) this.items.push(new Peak());
    const out = this.value;
    out.length = n;
    for (let i = 0; i < this.items.length; i++) {
      const v = this.items[i].see(i < list.length ? list[i] : 0, now, loop);
      if (i < n) out[i] = Math.max(0, v);
    }
    return out;
  }
}

/** Peaks of a set of upgrade ids: each id stays while it was owned within FALL_MS. */
class SetPeak {
  readonly value: number[] = [];
  private readonly owned = new Uint8Array(UPGRADE_IDS);
  private readonly ids = Array.from({ length: UPGRADE_IDS }, () => new Peak());

  see(list: readonly number[], now: number, loop: boolean): number[] {
    const out = this.value;
    out.length = 0;
    this.owned.fill(0);
    for (const u of list) {
      if (u >= 0 && u < UPGRADE_IDS) this.owned[u] = 1;
      else out.push(u);
    }
    for (let u = 0; u < UPGRADE_IDS; u++) if (this.ids[u].see(this.owned[u], now, loop) > 0) out.push(u);
    return out;
  }
}

/** Ordinal values that a Markup before the ψ scale resets. */
const ORD_KEYS = ["ord", "over", "dynamic", "decrementy", "clicksLeft"] as const;
/** Run counts that Factor Shifts, Factor Boosts, and Collapses reset. */
const RUN_KEYS = ["op", "succAuto", "limAuto", "shifts", "boosts", "nineCompletions", "manifolds"] as const;

const peaksOf = <K extends string>(keys: readonly K[]): Record<K, Peak> => Object.fromEntries(keys.map((k) => [k, new Peak()])) as Record<K, Peak>;

/** Peaks of every value that fast resets cycle: ordinal values while Markups or resets loop, run values while resets loop. */
class RunPeaks {
  private readonly ordPeaks = peaksOf(ORD_KEYS);
  private readonly runPeaks = peaksOf(RUN_KEYS);
  private readonly runMs = new Peak();
  private readonly bestRate = new Peak();
  private readonly seconds = new Peak();
  private readonly peak = new Peak();
  private readonly darkManifolds = new Peak();
  private readonly incrementy = new BigPeak();
  private readonly maxCard = new BigPeak();
  private readonly factors = new ListPeak();
  private readonly completions = new ListPeak();
  private readonly iups = new ListPeak();
  private readonly darkUps = new ListPeak();
  private readonly upgrades = new SetPeak();
  private readonly run = { ms: 0, bestRate: 0 };
  private readonly collapse: State["collapse"];
  private readonly dark: State["dark"];

  constructor(
    private readonly out: State,
    live: State,
  ) {
    this.collapse = { ...live.collapse };
    this.dark = { ...live.dark };
  }

  /** Writes the live state into out with cycled values at their held peaks, OP at least the OP that resets met; outside a loop the peaks follow the live values. */
  see(live: State, now: number, loop: boolean, ordLoop: boolean, resetOp: number): void {
    const out = this.out;
    const ord = loop || ordLoop;
    Object.assign(out, live);
    for (const key of ORD_KEYS) out[key] = this.ordPeaks[key].see(live[key], now, ord);
    for (const key of RUN_KEYS) out[key] = this.runPeaks[key].see(key === "op" && loop ? Math.max(live.op, resetOp) : live[key], now, loop);
    this.run.ms = this.runMs.see(live.run.ms, now, ord);
    this.run.bestRate = this.bestRate.see(live.run.bestRate, now, ord);
    out.run = this.run;
    out.incrementy = this.incrementy.see(live.incrementy, now, loop);
    out.factors = this.factors.see(live.factors, now, loop);
    out.completions = this.completions.see(live.completions, now, loop);
    out.iups = this.iups.see(live.iups, now, loop);
    out.upgrades = this.upgrades.see(live.upgrades, now, loop);
    const c = Object.assign(this.collapse, live.collapse);
    c.seconds = this.seconds.see(live.collapse.seconds, now, loop);
    c.peak = this.peak.see(live.collapse.peak ? 1 : 0, now, loop) > 0;
    c.maxCard = this.maxCard.see(live.collapse.maxCard, now, loop);
    out.collapse = c;
    const d = Object.assign(this.dark, live.dark);
    d.ups = this.darkUps.see(live.dark.ups, now, loop);
    d.manifolds = this.darkManifolds.see(live.dark.manifolds, now, loop);
    out.dark = d;
  }
}

/** A loop of events: on once a running total rises at least LOOP_RESETS a second, while it rises at least stay a second, and for LOOP_LINGER_MS after. */
class Loop {
  on = false;
  private readonly rate = new Rate(RESET_SPAN_MS);
  private until = -Infinity;

  constructor(private readonly stay = LOOP_RESETS) {}

  see(total: number, now: number, allowed: boolean): boolean {
    if (this.rate.see(total, now) >= (this.on ? this.stay : LOOP_RESETS)) this.until = now + LOOP_LINGER_MS;
    this.on = allowed && now < this.until;
    return this.on;
  }

  clear(): void {
    this.until = -Infinity;
    this.on = false;
  }
}

/** What the player sets that changes what a run can reach: Singularity level, Functions, Challenges, Omega Challenge, Aleph upgrades, and automation. */
function stageOf(s: State, k: Float64Array): void {
  const c = s.collapse;
  const q = c.qol;
  k[0] = singLevel(s);
  k[1] = s.sing.bought.length;
  k[2] = s.challenge;
  k[3] = s.omega.active;
  k[4] = s.omega.pair[0] ?? 0;
  k[5] = s.omega.pair[1] ?? 0;
  k[6] = c.aups.length;
  k[7] = Number(s.autoMax) + 2 * Number(s.autoMarkup) + 4 * Number(c.autoShift) + 8 * Number(c.autoBoost) + 16 * Number(q.autoBuy) + 32 * Number(q.autoComplete) + 64 * Number(q.autoCollapse) + 128 * Number(q.ignoreTen) + 256 * Number(q.ignoreEight);
  k[8] = c.shiftAuto;
  k[9] = c.boostAuto;
  k[10] = q.collapseAfter;
  k[11] = q.completeAt;
  k[12] = q.eightAt;
}

/** Watches the stage for a change by the player. */
class Stage {
  private readonly key = new Float64Array(13).fill(NaN);
  private readonly next = new Float64Array(13);

  /** Whether the stage changed since the last call. */
  changed(s: State): boolean {
    stageOf(s, this.next);
    let same = true;
    for (let i = 0; i < this.key.length; i++) if (!Object.is(this.key[i], this.next[i])) same = false;
    this.key.set(this.next);
    return !same;
  }
}

/** Names of the loop rates the header shows, with what each counts. */
export const LOOP_TAGS = {
  collapse: { name: "Collapse", hint: "Collapses per second" },
  boost: { name: "Factor Boost", hint: "Factor Boosts per second" },
} as const;
export type LoopTag = keyof typeof LOOP_TAGS;

/** Deepest reset that a fast loop repeats, from RESET, or 0. */
export type LoopDepth = 0 | typeof RESET.shift | typeof RESET.boost | typeof RESET.collapse;

interface ResetMark {
  depth: LoopDepth;
  when: ((s: State) => boolean) | undefined;
  nodes: HTMLElement[];
  titles: string[];
  shown: LoopDepth;
}

const resetMarks: ResetMark[] = [];

/** Marks a built element as reset by every fast loop of at least depth, while when holds. */
export function resetBy(el: HTMLElement, depth: LoopDepth, when?: (s: State) => boolean): void {
  el.classList.add("resettable");
  const nodes = [el, ...el.querySelectorAll<HTMLElement>("[title]")];
  resetMarks.push({ depth, when, nodes, titles: nodes.map((n) => n.title), shown: 0 });
}

/** Dims the marked elements that a fast loop of the given depth resets and adds that reset to their titles. */
export function markResets(depth: LoopDepth, s: State): void {
  for (const m of resetMarks) {
    const shown = depth >= m.depth && (!m.when || m.when(s)) ? depth : 0;
    if (shown === m.shown) continue;
    m.shown = shown;
    setClass(m.nodes[0], "loop-reset", shown > 0);
    const reason = shown === 0 ? "" : `Each ${RESET_NAME[shown]} resets this`;
    m.nodes[0].dataset["reset"] = reason;
    for (let i = 0; i < m.nodes.length; i++) {
      if (hasLiveTip(m.nodes[i])) continue;
      const base = m.titles[i];
      const title = base && reason ? `${base} · ${reason}` : base || reason;
      if (title) setTitle(m.nodes[i], title);
      else m.nodes[i].removeAttribute("title");
    }
  }
}

/** Watches automatic reset loops: while one cycles fast, the interface reads each value it cycles at its held peak, and the header names the loop's rate. */
export class Steady {
  /** Whether Factor Shifts, Factor Boosts, or Collapses repeat faster than a reader can follow. */
  looping = false;
  /** Deepest reset that repeats at least LOOP_RESETS a second, and stays until it falls below DEPTH_STAY. */
  depth: LoopDepth = 0;
  /** The loop whose rate the header shows, or null. */
  tag: LoopTag | null = null;
  /** The shown rate of that loop per real second, eased in log space. */
  rate = 0;
  private live: State | null = null;
  private held: State | null = null;
  private peaks: RunPeaks | null = null;
  private readonly runLoop = new Loop();
  private readonly shiftLoop = new Loop(DEPTH_STAY);
  private readonly boostLoop = new Loop(DEPTH_STAY);
  private readonly collapseLoop = new Loop(DEPTH_STAY);
  private readonly ordLoop = new Loop();
  private readonly collapses = new Rate(COLLAPSE_SPAN_MS);
  private readonly stage = new Stage();
  /** Automatic run resets seen: one per update with a Factor Shift reset, plus each Collapse. */
  private runResets = 0;
  private runs = 0;
  private collapsed = 0;
  private manual = 0;
  private last = NaN;
  private logRate = 0;

  /** Takes the live state once per interface update at real time now and returns the state to show. */
  update(live: State, now: number): State {
    const cleared = watchCleared(live);
    if (live !== this.live || !this.held || !this.peaks) {
      this.live = live;
      this.held = { ...live };
      this.peaks = new RunPeaks(this.held, live);
      this.runLoop.clear();
      this.shiftLoop.clear();
      this.boostLoop.clear();
      this.collapseLoop.clear();
      this.ordLoop.clear();
      this.tag = null;
      this.runs = cleared.runs;
      this.collapsed = cleared.collapses;
      this.manual = cleared.manual;
    }
    if (cleared.runs !== this.runs) this.runResets++;
    this.runs = cleared.runs;
    this.runResets += Math.max(0, cleared.collapses - this.collapsed);
    this.collapsed = cleared.collapses;
    const main = !inVerse(live);
    const automatic = main && (live.collapse.unlocked || hasPerk(live, "autoShift"));
    const run = this.runLoop.see(this.runResets, now, automatic);
    const c = live.collapse;
    const tier3 = milestone(live, TIER3_MILESTONE);
    const autoShift = main && (hasPerk(live, "autoShift") || (tier3 && c.autoShift));
    const shift = this.shiftLoop.see(cleared.runs, now, autoShift);
    const boost = this.boostLoop.see(cleared.boosts, now, main && tier3 && (c.autoShift || c.autoBoost));
    const collapse = this.collapseLoop.see(cleared.collapses, now, main && c.qol.autoCollapse && milestone(live, AUTO_COLLAPSE_MILESTONE));
    this.depth = collapse ? RESET.collapse : boost ? RESET.boost : shift ? RESET.shift : 0;
    const ord = this.ordLoop.see(cleared.clears, now, main && live.autoMarkup && (has(live, MARKUP_AUTOBUYER) || live.collapse.unlocked));
    this.looping = run;
    const restaged = this.stage.changed(live) || cleared.manual !== this.manual;
    this.manual = cleared.manual;
    this.peaks.see(live, now, run && !restaged, ord && !restaged, cleared.takeOp());
    this.pickTag(main ? this.collapses.see(cleared.collapses, now) : 0, main ? boostRate(live) * clockSpeed(live) : 0, now);
    return run || ord ? this.held : live;
  }

  /** The state the interface shows between updates. */
  shown(live: State): State {
    return (this.runLoop.on || this.ordLoop.on) && live === this.live && this.held ? this.held : live;
  }

  private pickTag(collapses: number, boosts: number, now: number): void {
    const was = this.tag;
    let tag: LoopTag | null = null;
    let rate = 0;
    if (collapses >= (was === "collapse" ? COLLAPSE_HIDE : COLLAPSE_SHOW)) {
      tag = "collapse";
      rate = collapses;
    } else if (boosts >= (was === "boost" ? BOOST_HIDE : BOOST_SHOW)) {
      tag = "boost";
      rate = boosts;
    }
    const dt = Number.isFinite(this.last) ? Math.max(0, now - this.last) / 1000 : 0;
    this.last = now;
    this.tag = tag;
    if (!tag) return;
    const target = Math.log(rate);
    this.logRate = tag !== was || !Number.isFinite(this.logRate) ? target : this.logRate + (target - this.logRate) * (1 - Math.exp(-dt / RATE_TAU));
    this.rate = Math.exp(this.logRate);
  }
}
