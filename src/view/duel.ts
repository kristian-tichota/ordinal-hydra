import Decimal from "break_eternity.js";
import { Container, type Sprite } from "pixi.js";
import { sound } from "../audio/sound";
import { ABILITY_CUES, ASPECTS, type Cue, OPPONENTS, PERKS, ROLE, type RuleId, SOLARIZED, type TierSpec, VIEW } from "../config";
import { type DuelResult, goalStrength, opponent, regrowthLabel } from "../game/arena";
import { BLOW, type Battle, type Fighter, HEADS, type Rules, type Strength, Unfold, cmpStrength, effRegrowth, rootNecksOrd, seek, strengthHtml, tally } from "../math/battle";
import { bigText, numText } from "../math/magnitude";
import { type Ord, type Term, ZERO, cmp, finiteValue, fund, isOne, isSucc, isZero, pred, toText } from "../math/ordinal";
import { Stride, crown } from "../math/stride";
import { ICON, goalHtml, rewardHtml } from "../ui/format";
import type { Ui } from "../ui/ui";
import { CLEAR, Fronds, IDLE, RUSH, SWEEP } from "./frond";
import type { HydraView } from "./hydra";
import { Palette } from "./palette";
import { SpritePen } from "./pen";
import { DISC_RADIUS, EMBLEM_SIZE, type Textures, centered, mix } from "./textures";

const RULES: readonly RuleId[] = ["hubris", "blood", "lull", "volley"];
const NONE: readonly Term[] = [];

const BLOWS = 0;
const FINISH = 1;
const HOLD = 2;

const BUMP: Keyframe[] = [{ transform: "scale(1.3)" }, { transform: "scale(1)" }];
const TICK: Keyframe[] = [{ transform: "scale(1.12)" }, { transform: "scale(1)" }];
const FALL: Keyframe[] = [{ transform: "translateY(-0.5em) scale(1.25)", opacity: 0.3 }, { transform: "none", opacity: 1 }];
const BUMP_MS = 280;
const TICK_MS = 180;
const FALL_MS = 420;
const LEAD_S = 0.55;
const RISE_S = 0.55;
const FADE_S = 0.3;
const STAND_S = 0.4;
const HOLD_S = 1.5;
const WON_HOLD_S = 2;
const LULL_S = 0.32;
const CUE_S = 0.3;
const WASH_W = 7;
const FIT_W_S = 5;
const PULSE_W = 9;
const PALE = 1;
const RUSH_FROM = 10;
const RUSH_MIN = 6;
const RUSH_UNTIL = 3;
const RUSH_MAX = 64;
const RUSH_S = 2.6;
const UNFOLD_S = 1.15;
const SWEEP_S = 1.25;
const GROUP = 3;
const GROUP_S = 1.8;
const GROUP_MAX = 8;
const SHOWCASE_S = 11;
const STAND_IN = 4;
const ENDLESS = 64;
const TOWER_FROM = 4;
const TOWER_TO = 12;
const CLEAR_S = 1.9;
const HURRY_S = 3.5;
const MIN_BEAT_S = 0.75;
const OPENERS = 2;
const LADDER = 60;
const LADDER_COPIES = 6;
const WHITTLE = 400;
const CLIMB = 4;
const COUNT_PAD = 28;
const FORWARD = 400;
const EXACT = 2 ** 53;
const FIT_W = 620;
const FIT_PAD = 20;
const TOKEN = 22;
const TOKEN_INSET = 46;
const GLYPH = 1.45;
const LINE_TERMS = 6;
const TONES = 5;

const LIGHT_NECK_INK = [0.58, 0.4, 0.22, 0.06, 0];
const LIGHT_NECK_BG = [0, 0, 0, 0, 0.12];
const LIGHT_HEAD_INK = [0.24, 0.12, 0, 0, 0];
const LIGHT_HEAD_BG = [0, 0, 0, 0.1, 0.18];
const DARK_NECK_INK = [0.28, 0.1, 0, 0, 0];
const DARK_NECK_HI = [0, 0, 0.12, 0.28, 0.42];
const DARK_HEAD_INK = [0.06, 0, 0, 0, 0];
const DARK_HEAD_HI = [0, 0.1, 0.22, 0.34, 0.46];

interface SpireSplit {
  readonly promoted: Term | null;
  readonly outer: readonly Term[];
  readonly loose: number;
}

const reducedMotion = (): boolean => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

function smooth(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/** Writes an ordinal as a sum, eliding the middle of a long one. */
function spell(a: Ord, plus: string): string {
  const n = a.length;
  if (n === 0) return "0";
  let out = "";
  for (let i = 0; i < n; i++) {
    if (n > LINE_TERMS && i === 2) {
      out += `${plus}…`;
      i = n - 4;
      continue;
    }
    const t = a[i];
    const exp = t.exp.length === 0 ? "" : isOne(t.exp) ? "ω" : `ω<sup>${spell(t.exp, "+")}</sup>`;
    out += `${i > 0 ? plus : ""}${exp}${exp && t.coef > 1 ? "·" : ""}${exp && t.coef === 1 ? "" : numText(t.coef)}`;
  }
  return out;
}

/** Returns the number of largest-first sweeps that bring a top exponent down to nothing. */
function ladder(exp: Ord, copies: number): number {
  const r = Math.max(1, Math.min(LADDER_COPIES, copies));
  let steps = 1;
  for (let e = exp; e.length > 0 && steps < LADDER; steps++) e = isSucc(e) ? pred(e) : fund(e, r);
  return steps;
}

/** Splits root terms into the promoted Spire trunk, compact sibling spires, and loose base heads. */
function splitSpire(root: readonly Term[], canopy: boolean): SpireSplit {
  let loose = 0;
  const spires: Term[] = [];
  for (let i = 0; i < root.length; i++) {
    const t = root[i];
    if (t.exp.length === 0) loose += t.coef;
    else spires.push(t);
  }
  if (spires.length === 0) return { promoted: null, outer: NONE, loose };
  const idx = canopy ? 0 : spires.length - 1;
  const promoted = spires[idx];
  const outer: Term[] = [];
  for (let i = 0; i < spires.length; i++) {
    const t = spires[i];
    if (i !== idx) outer.push(t);
    else if (t.coef > 1) outer.push({ exp: t.exp, coef: t.coef === Infinity ? Infinity : t.coef - 1 });
  }
  return { promoted, outer, loose };
}

/** Plays a resolved Arena duel as a frond hydra on its own layer. */
export class DuelShow {
  active = false;
  /** Share of the main hydra that the duel hides. */
  cover = 0;
  private readonly layer = new Container();
  private readonly pen: SpritePen;
  private readonly fronds = new Fronds();
  private readonly palette = new Palette();
  private readonly neckTones = new Uint32Array(TONES);
  private readonly headTones = new Uint32Array(TONES);
  private readonly token = new Container();
  private readonly disc: Sprite;
  private readonly glyph: Sprite;
  private readonly unfold = new Unfold();
  private readonly stride = new Stride();
  private readonly vast = new Set<string>();
  private readonly cues: Cue[] = [];
  private readonly tower: Term[] = [];
  private blurKey = "";
  private blur: Ord = ZERO;
  private readonly lines: string[] = [];
  private dark = false;
  private wash = 0;
  private pale = 0;
  private tokenPulse = 0;
  private phase = BLOWS;
  private clock = 0;
  private wait = 0;
  private span = 0;
  private age = 0;
  private elapsed = 0;
  private endAt = 0;
  private beats = 0;
  private hurried = false;
  private shownLarge = false;
  private spire = false;
  private lifted = false;
  private beating = false;
  private struck = false;
  private flipped = false;
  private stumped = false;
  private single = false;
  private pitch = 0;
  private cueIn = 0;
  private lullIn = 0;
  private from: Battle | null = null;
  private shapeHtml = "";
  private fighter: Fighter = { ord: [], term: null, label: "", n0: 0, rawN0: 0, regrowth: { kind: "lin" }, aspects: [], brood: 0, divisor: 1, canopy: false, pulse: false };
  private battle: Battle = { ord: [], n: new Decimal(0), regrew: 0, gain: new Decimal(0), mark: null };
  private target: Strength | null = null;
  private winState: Battle | null = null;
  private reached = false;
  private n0 = 0;
  private prevLiveN = 0;
  private goals: Strength[] = [];
  private won: boolean[] = [];
  private goalAt = 0;
  private reachCount = 0;
  private climbFrom = 0;
  private rules: Rules = {};
  private banked: string | null = null;
  private gained = false;
  private collapsed = false;
  private live = "";
  private sum = "";
  private finalHtml = "";
  private verdict = "";
  private tint: number = ROLE.foe;
  private onDone: () => void = () => undefined;
  private homeX = 0;
  private homeY = 0;
  private goalX = 0;
  private goalY = 0;
  private goalS = 1;
  private atX = 0;
  private atY = 0;
  private room = 0;
  private countAnim: Animation | null = null;
  private totalAnim: Animation | null = null;

  constructor(
    private readonly view: HydraView,
    private readonly tex: Textures,
    private readonly ui: Ui,
    parent: Container,
  ) {
    this.pen = new SpritePen(tex);
    this.disc = centered(tex.disc, this.token);
    this.glyph = centered(tex.emblems[0], this.token);
    this.layer.addChild(this.pen.layer, this.token);
    this.layer.visible = false;
    parent.addChild(this.layer);
    ui.duel.end.addEventListener("click", () => this.skip());
  }

  setTheme(dark: boolean): void {
    this.dark = dark;
    this.glyph.tint = dark ? SOLARIZED.base03 : SOLARIZED.base3;
    this.paint();
  }

  start(result: DuelResult, onDone: () => void): void {
    const spec = opponent(result.style);
    const f = result.fighter;
    this.rules = result.rules;
    this.fighter = f;
    this.n0 = f.n0;
    this.prevLiveN = f.n0;
    this.collapsed = false;
    this.battle = { ord: f.ord, n: new Decimal(f.n0), regrew: 0, gain: new Decimal(0), mark: null };
    this.unfold.reset();
    const tier = result.after > result.before ? spec.tiers[result.before] : undefined;
    this.target = tier ? goalStrength(tier.goal) : null;
    this.winState = this.target?.kind === "num" ? seek(this.battle, this.rules, f, this.target.mag) : null;
    this.reached = false;
    this.goals = [];
    this.won = [];
    this.ladderGoals(spec.tiers, result.before, result.after);
    this.goalAt = 0;
    const end = this.target ?? result.strength;
    this.reachCount = this.goals.filter((g) => cmpStrength(end, g) >= 0).length;
    this.stride.reset();
    this.vast.clear();
    this.tower.length = 0;
    this.blurKey = "";
    this.onDone = onDone;
    this.finalHtml = strengthHtml(end);
    const gained = result.after > result.before;
    this.gained = gained;
    const aimed = spec.tiers[result.before];
    const targetText = aimed ? goalHtml(aimed.goal) : "";
    const reward = gained ? ` · ${rewardHtml(result.laurels, result.apples)}` : "";
    const perk = result.perks.length ? ` · ${ICON.perk}${PERKS[result.perks[0]].name}` : "";
    const miss = !gained && aimed ? ` · Short of ≥ ${targetText} · Rest ${Math.ceil(result.restMs / 1000)} s` : "";
    this.verdict = `${result.after}/${spec.tiers.length}${reward}${perk}${miss}`;
    this.tint = ROLE.foe;
    const over = this.slain();
    const duel = this.ui.duel;
    duel.root.hidden = false;
    const aspName = f.aspects.map((id) => ` · ${ASPECTS.find((a) => a.id === id)?.name ?? ""}`).join("");
    const allies = (aimed?.allies ?? []).map((id) => ` + ${opponent(id).name}`).join("");
    duel.who.innerHTML = `${spec.name}${allies} · r = <b>${regrowthLabel(f.regrowth)}</b>${aspName}`;
    duel.goal.innerHTML = targetText ? `Goal ≥ <b>${targetText}</b>` : "";
    duel.goal.classList.remove("won");
    duel.end.hidden = over;
    duel.total.textContent = this.rules.lull || f.canopy || this.rules.blood ? `Σ ${numText(f.n0)}` : "";
    duel.verdict.textContent = "";
    duel.count.classList.toggle("frozen", f.canopy && !f.pulse && !this.rules.blood);
    this.sum = "";
    this.banked = null;
    this.shapeHtml = "";
    this.cues.length = 0;
    if (f.aspects.length > 0) this.cues.push("ward");
    for (const rule of RULES) if (this.rules[rule]) this.cues.push(ABILITY_CUES[rule]);
    this.cueIn = CUE_S;
    this.lullIn = 0;
    const root = this.terms(this.battle);
    const fronds = this.fronds;
    this.spire = f.aspects.includes("spire");
    const split = this.spire ? splitSpire(root, f.canopy) : null;
    this.lifted = Boolean(split && split.promoted !== null);
    fronds.lift = this.lifted;
    fronds.reset();
    fronds.canopy = f.canopy && !this.lifted;
    fronds.hydria = f.pulse;
    fronds.aegis = f.aspects.includes("aegis");
    fronds.armed = !over;
    fronds.rise = 0;
    this.still();
    this.homeX = this.view.toScreenX(0);
    this.homeY = this.view.toScreenY(0);
    this.disc.tint = this.tint;
    this.glyph.texture = this.tex.emblems[OPPONENTS.indexOf(spec)];
    this.tokenPulse = 0;
    this.token.scale.set(1);
    this.pale = 0;
    this.wash = 0;
    this.paint();
    this.active = true;
    this.phase = over ? FINISH : BLOWS;
    this.span = STAND_S;
    this.clock = 0;
    this.age = 0;
    this.wait = LEAD_S;
    this.elapsed = 0;
    this.endAt = VIEW.duelMaxMs / 1000 - CLEAR_S;
    this.beats = 0;
    this.hurried = false;
    this.shownLarge = false;
    this.beating = false;
    this.climbFrom = 0;
    this.room = this.ui.viewport().w - COUNT_PAD;
    this.live = numText(f.rawN0);
    this.write(this.live);
    this.spell();
    this.fit();
    this.atX = this.goalX;
    this.atY = this.goalY;
    fronds.scale = this.goalS;
  }

  /** Lays the duel out from the live frond bounds below the duel header. */
  fit(): void {
    if (!this.active) return;
    const v = this.ui.viewport();
    const box = this.ui.duel.root;
    box.style.left = `${v.x}px`;
    box.style.width = `${v.w}px`;
    this.room = v.w - COUNT_PAD;
    const top = Math.min(v.y + v.h * 0.52, Math.max(v.y, box.getBoundingClientRect().bottom));
    const h = Math.max(120, v.y + v.h - top);
    const f = this.fronds;
    const bw = Math.max(200, f.boxMaxX - f.boxMinX);
    const bh = Math.max(180, f.boxMaxY - f.boxMinY);
    const scale = Math.max(0.12, Math.min(v.w / FIT_W, (v.w - FIT_PAD * 2) / bw, (h - FIT_PAD * 2) / bh));
    this.goalS = scale;
    this.goalX = v.x + v.w / 2 - ((f.boxMinX + f.boxMaxX) / 2) * scale;
    this.goalY = top + h - FIT_PAD - f.boxMaxY * scale;
    this.token.position.set(v.x + v.w - TOKEN_INSET, top + TOKEN_INSET);
    this.disc.scale.set(TOKEN / DISC_RADIUS);
    this.glyph.scale.set((TOKEN * GLYPH) / EMBLEM_SIZE);
  }

  /** Shortens the duel to a few sweeps; a second call ends the beats. */
  hurry(): void {
    if (!this.active || this.phase !== BLOWS) return;
    if (this.hurried) return this.finish();
    this.hurried = true;
    this.endAt = Math.min(this.endAt, this.elapsed / 1000 + HURRY_S);
  }

  skip(): void {
    if (!this.active) return;
    if (this.phase === BLOWS) this.finish();
    else if (this.phase === HOLD) this.clock = this.span;
  }

  update(dt: number): void {
    const goal = this.active ? 1 : 0;
    if (this.cover !== goal) {
      this.cover = Math.max(0, Math.min(1, this.cover + (goal ? dt : -dt) / FADE_S));
      const k = smooth(this.cover);
      this.view.world.alpha = 1 - k;
      this.layer.alpha = k;
      this.layer.visible = k > 0;
    }
    if (!this.active) return;
    const fronds = this.fronds;
    this.age += dt;
    fronds.rise = Math.min(1, this.age / RISE_S);
    const k = smooth(fronds.rise);
    const near = 1 - Math.exp(-dt * FIT_W_S);
    this.atX += (this.goalX - this.atX) * near;
    this.atY += (this.goalY - this.atY) * near;
    fronds.scale += (this.goalS - fronds.scale) * near;
    fronds.x = this.homeX + (this.atX - this.homeX) * k;
    fronds.y = this.homeY + (this.atY - this.homeY) * k;
    if (this.tokenPulse > 1e-3) {
      this.tokenPulse *= Math.exp(-dt * PULSE_W);
      this.token.scale.set(1 + 0.14 * this.tokenPulse);
    } else if (this.tokenPulse !== 0) {
      this.tokenPulse = 0;
      this.token.scale.set(1);
    }
    if (Math.abs(this.pale - this.wash) > 1e-3) {
      this.wash += (this.pale - this.wash) * (1 - Math.exp(-dt * WASH_W));
      this.paint();
    }
    const t = this.phase === BLOWS ? this.blows(dt) : this.phase === FINISH ? this.finishing(dt) : this.holding(dt);
    if (!this.active) return;
    fronds.step(dt, t);
    this.pen.begin();
    fronds.draw(this.pen, t);
    this.pen.end();
  }

  private paint(): void {
    const p = this.palette;
    p.set(this.dark, this.wash);
    const bg = p.bg;
    const hue = ROLE.hydra;
    const washMix = (this.dark ? 0.36 : 0.44) * this.wash;
    for (let i = 0; i < TONES; i++) {
      let n = this.dark ? mix(hue, SOLARIZED.base02, DARK_NECK_INK[i]) : mix(hue, SOLARIZED.base02, LIGHT_NECK_INK[i]);
      n = this.dark ? mix(n, SOLARIZED.base2, DARK_NECK_HI[i]) : mix(n, bg, LIGHT_NECK_BG[i]);
      let h = this.dark ? mix(hue, SOLARIZED.base02, DARK_HEAD_INK[i]) : mix(hue, SOLARIZED.base02, LIGHT_HEAD_INK[i]);
      h = this.dark ? mix(h, SOLARIZED.base2, DARK_HEAD_HI[i]) : mix(h, bg, LIGHT_HEAD_BG[i]);
      this.neckTones[i] = mix(n, bg, washMix);
      this.headTones[i] = mix(h, bg, washMix);
    }
    const pale = this.dark ? 0.34 : 0.42;
    this.pen.setColors(this.neckTones, this.headTones, mix(this.tint, bg, pale * this.wash), mix(ROLE.hydra, bg, this.dark ? 0.3 : 0.45), bg);
  }

  private ladderGoals(tiers: readonly TierSpec[], from: number, to: number): void {
    const start: Strength = { kind: "num", mag: new Decimal(this.n0) };
    tiers.forEach((tier, i) => {
      const goal = goalStrength(tier.goal);
      if (cmpStrength(goal, start) <= 0) return;
      this.goals.push(goal);
      this.won.push(i >= from && i < to);
    });
  }

  /** Advances consecutive duel beats continuously. */
  private blows(dt: number): number {
    const fronds = this.fronds;
    this.elapsed += dt * 1000;
    this.timers(dt);
    if (!this.beating) {
      this.wait -= dt;
      if (this.wait > 0) return 0;
      this.next();
      return 0;
    }
    this.clock += dt;
    const t = Math.min(1, this.clock / fronds.dur);
    if (!this.struck && t >= fronds.hit && fronds.kind !== IDLE) {
      this.struck = true;
      this.tokenPulse = 1;
      sound.play("strike", fronds.cutX, 0, fronds.kind >= SWEEP ? 0.97 : 0.91);
      sound.play("cut", fronds.cutX, this.pitch);
    }
    if (fronds.kind === RUSH && this.lines.length > 0) this.shape(this.lines[Math.min(this.lines.length - 1, Math.floor(fronds.chainShare(t) * this.lines.length))]);
    if (!this.flipped && t >= fronds.flip) {
      this.flipped = true;
      this.resolve();
    }
    if (this.clock < fronds.dur) return t;
    const over = this.clock - fronds.dur;
    if (this.reached || this.collapsed || this.slain()) {
      this.beating = false;
      this.still();
      this.finish();
      return 0;
    }
    this.next(Math.min(over, 0.016));
    return this.active && this.phase === BLOWS && fronds.dur > 0 ? Math.min(1, this.clock / fronds.dur) : 0;
  }

  /** Plays the opening cues in turn and lets a lulled counter fall. */
  private timers(dt: number): void {
    if (this.cues.length > 0 && (this.cueIn -= dt) <= 0) {
      sound.play(this.cues.shift()!);
      this.cueIn = CUE_S;
    }
    if (this.lullIn > 0 && (this.lullIn -= dt) <= 0) this.lulled();
  }

  /** Advances the battle by one beat and starts its motion. */
  private next(carry = 0): void {
    const f = this.fighter;
    const rules = this.rules;
    const fronds = this.fronds;
    const before = this.battle;
    const top = this.under();
    const left = this.endAt - this.elapsed / 1000;
    if (!top || left < MIN_BEAT_S) return this.finish();
    const root = this.terms(before);
    const spBefore = this.spire ? splitSpire(root, f.canopy) : null;
    if (this.spire && this.lifted && (!spBefore || spBefore.promoted === null)) {
      this.lifted = false;
      fronds.lift = false;
      fronds.canopy = f.canopy;
    }
    if (this.lifted && spBefore && spBefore.promoted) {
      this.nextSpire(before, root, spBefore, left, carry);
      return;
    }
    const was = root;
    const canopy = f.canopy;
    this.shownLarge ||= canopy || finiteValue(top.exp) === null;
    const cost = canopy ? ladder(top.exp, this.regrown(before)) : Math.max(1, was.length);
    const reserve = !this.shownLarge && was.some((t) => finiteValue(t.exp) === null) ? SHOWCASE_S : 0;
    const slack = left - Math.ceil(cost / GROUP) * GROUP_S - reserve;
    const whole = this.stride.whole(top.exp, top.coef, canopy, slack < UNFOLD_S && (this.hurried || this.beats++ >= OPENERS));
    const heads = crown(top.exp);
    const veiled = this.blurKey !== "" && top.exp === this.blur;
    const endless = !whole && !veiled && finiteValue(top.exp) === null && !isSucc(top.exp) && this.regrown(before) === Infinity;
    const chained = !veiled && !whole && !f.canopy && this.stride.chain > 2 && heads >= RUSH_MIN && heads <= RUSH_MAX && slack >= RUSH_S && (heads > RUSH_FROM || slack < (heads - RUSH_UNTIL) * UNFOLD_S);
    const small = reserve > 0 ? was.reduce((n, t) => n + (finiteValue(t.exp) === null ? 0 : 1), 0) : GROUP_MAX;
    const group = slack >= SWEEP_S ? 1 : Math.max(1, Math.min(small, GROUP_MAX, Math.ceil(cost / Math.max(1, Math.floor(left / GROUP_S)))));
    this.from = before;
    this.single = !whole || veiled;
    this.stumped = !isZero(top.exp) && isSucc(top.exp);
    this.pitch = isZero(top.exp) ? 0 : this.stumped ? 1 : 2;
    let low = heads;
    if (veiled) {
      this.advance(1);
      const under = this.battle.ord[this.battle.ord.length - 1];
      low = under ? crown(under.exp) : 0;
      if (low === RUSH_UNTIL && !this.reached && !this.battle.collapsed) this.raise();
      else this.blurKey = "";
    } else if (chained) low = this.stepDown(heads);
    else if (!whole) this.advance(1);
    else this.drop(group);
    if (endless && !this.reached && !this.battle.collapsed) this.veil(top.exp);
    const under = this.battle.ord[this.battle.ord.length - 1];
    if (this.tower.length > 0 && !veiled && (!under || cmp(under.exp, this.tower[this.tower.length - 1].exp) >= 0)) this.tower.length = 0;
    const rest = this.terms(this.battle);
    fronds.trunkFrom = 0;
    fronds.trunkTo = 0;
    if (this.battle.collapsed) fronds.armed = false;
    if (this.battle.collapsed) fronds.clear(was);
    else if (veiled) fronds.rush(was, rest, heads, low, true);
    else if (chained) fronds.rush(was, rest, heads, low);
    else if (whole && !veiled) fronds.sweep(was, rest, group > 1 || rules.torch || f.canopy ? 0 : this.regrown(before));
    else fronds.cut(was, rest, Boolean(rules.torch));
    if (fronds.kind === IDLE) fronds.dur = STAND_S;
    this.fit();
    this.beating = true;
    this.clock = carry;
    this.struck = false;
    this.flipped = false;
  }

  /** Advances a lifted Spire duel with the active trunk open. */
  private nextSpire(before: Battle, root: readonly Term[], spBefore: SpireSplit, left: number, carry: number): void {
    const f = this.fighter;
    const rules = this.rules;
    const fronds = this.fronds;
    const promoted = spBefore.promoted!;
    const wasExp = promoted.exp;
    const baseCut = !f.canopy && spBefore.loose > 0;
    this.from = before;
    this.shownLarge = true;
    if (baseCut) {
      const whole = this.stride.whole(ZERO, spBefore.loose, false, left < SWEEP_S * 2 && (this.hurried || this.beats++ >= OPENERS));
      this.single = !whole;
      this.stumped = false;
      this.pitch = 0;
      if (whole) this.drop(1);
      else this.advance(1);
      const rest = this.terms(this.battle);
      const spAfter = splitSpire(rest, f.canopy);
      fronds.trunkFrom = 1;
      fronds.trunkTo = spAfter.promoted ? 1 : 0;
      fronds.setBase(spBefore.outer, spAfter.outer, spBefore.loose, spAfter.loose, true, false);
      if (this.battle.collapsed) {
        fronds.armed = false;
        fronds.clear(wasExp);
      } else if (whole) fronds.sweep(wasExp, wasExp);
      else fronds.cut(wasExp, wasExp);
    } else {
      const singleTrunk = promoted.coef === 1 && (Boolean(rules.torch) || this.regrown(before) <= 1);
      const front = singleTrunk && wasExp.length > 0 ? wasExp[wasExp.length - 1] : promoted;
      const cost = singleTrunk ? Math.max(1, wasExp.length) : Math.max(1, root.length + 2);
      const slack = left - Math.ceil(cost / GROUP) * GROUP_S;
      const whole = this.stride.whole(front.exp, front.coef, !singleTrunk && f.canopy, slack < UNFOLD_S && (this.hurried || this.beats++ >= OPENERS));
      const group = slack >= SWEEP_S ? 1 : Math.max(1, Math.min(GROUP_MAX, Math.ceil(cost / Math.max(1, Math.floor(left / GROUP_S)))));
      this.single = !whole;
      this.stumped = !isZero(front.exp) && isSucc(front.exp);
      this.pitch = isZero(front.exp) ? 0 : this.stumped ? 1 : 2;
      if (!whole) this.advance(1);
      else if (singleTrunk) this.whittle(wasExp, group);
      else this.drop(group);
      const rest = this.terms(this.battle);
      const spAfter = splitSpire(rest, f.canopy);
      const nowExp = spAfter.promoted ? spAfter.promoted.exp : NONE;
      fronds.trunkFrom = 1;
      fronds.trunkTo = spAfter.promoted ? 1 : spAfter.loose === 1 && rest.length === 1 ? 2 : 0;
      if (this.battle.collapsed) fronds.armed = false;
      if (this.battle.collapsed || rest.length === 0) {
        fronds.setBase(spBefore.outer, NONE, spBefore.loose, 0, false, false);
        fronds.clear(wasExp);
      } else if (!spAfter.promoted) {
        fronds.setBase(spBefore.outer, NONE, spBefore.loose, spAfter.loose, false, false);
        fronds.swapTrunk(wasExp, NONE);
      } else {
        const sameDown = cmp(nowExp, wasExp) < 0;
        const spawned = !whole && sameDown && spAfter.promoted.coef > 1;
        fronds.setBase(spBefore.outer, spAfter.outer, spBefore.loose, spAfter.loose, false, spawned);
        if (!whole && sameDown) fronds.cut(wasExp, nowExp, false);
        else if (whole && singleTrunk && sameDown) fronds.sweep(wasExp, nowExp, 0);
        else fronds.swapTrunk(wasExp, nowExp);
      }
    }
    if (fronds.kind === IDLE) fronds.dur = STAND_S;
    this.fit();
    this.beating = true;
    this.clock = carry;
    this.struck = false;
    this.flipped = false;
  }

  /** Advances the battle by one engine step at a level. */
  private advance(level: 1 | 5): void {
    const b = this.battle;
    this.battle = this.unfold.step(b, this.rules, this.fighter, level, this.target);
    this.mark(b, this.battle);
    this.arrive();
  }

  /** Drops up to count runs under the blade, each in one exact step. */
  private drop(count: number): void {
    for (let i = 0; i < count && !this.reached && !this.battle.collapsed && this.battle.ord.length > 0; i++) {
      const b = this.battle;
      const runs = this.terms(b).length;
      this.battle = this.unfold.sweep(b, this.rules, this.fighter, this.target);
      this.mark(b, this.battle);
      this.arrive();
      if (!this.fighter.canopy && this.terms(this.battle).length >= runs) break;
    }
  }

  /** Cuts runs on a single Spire trunk until count runs finish. */
  private whittle(sub: readonly Term[], count: number): void {
    const pivot = count < sub.length ? sub[sub.length - 1 - count].exp : null;
    for (let i = 0; i < WHITTLE && !this.reached && !this.battle.collapsed; i++) {
      const root = this.terms(this.battle);
      if (root.length !== 1 || root[0].coef !== 1 || root[0].exp.length === 0) break;
      const now = root[0].exp;
      if (pivot && cmp(now[now.length - 1].exp, pivot) >= 0) break;
      this.advance(1);
    }
  }

  /** Cuts down a chain of crowns to three heads and returns the crown it reached. */
  private stepDown(heads: number): number {
    this.lines.length = 0;
    while (heads > RUSH_UNTIL && !this.reached && !this.battle.collapsed) {
      this.advance(1);
      const top = this.under();
      if (!top || crown(top.exp) !== heads - 1) break;
      heads--;
      this.lines.push(this.spelled());
    }
    this.stride.chain = 0;
    return heads;
  }

  /** Shows the hydra at rest. */
  private still(): void {
    const root = this.terms(this.battle);
    if (this.lifted) {
      const sp = splitSpire(root, this.fighter.canopy);
      this.fronds.trunkFrom = this.fronds.trunkTo = sp.promoted ? 1 : 0;
      this.fronds.setBase(sp.outer, sp.outer, sp.loose, sp.loose, false, false);
      this.fronds.rest(sp.promoted ? sp.promoted.exp : NONE);
      return;
    }
    this.fronds.trunkFrom = this.fronds.trunkTo = 0;
    this.fronds.rest(root);
  }

  /** Returns the copies a cut neck of b regrows. */
  private regrown(b: Battle): number {
    const f = this.fighter;
    const at = this.rules.lull && !b.mark ? new Decimal(f.n0) : b.n;
    const raw = f.regrowth.kind === "const" ? f.regrowth.c : f.regrowth.kind === "chorus" ? rootNecksOrd(b.ord) : at.toNumber();
    return raw <= EXACT ? effRegrowth(raw, f.divisor, f.pulse) : Infinity;
  }

  /** Returns the run under the blade, or null without one. */
  private under(): Term | null {
    const terms = this.terms(this.battle);
    return terms.length === 0 ? null : terms[this.fighter.canopy ? 0 : terms.length - 1];
  }

  /** Returns the shown root runs of b; a run past exact counting has an endless count. */
  private terms(b: Battle): Term[] {
    const src = this.fighter.canopy && b.canopy ? b.canopy : b.ord;
    const out: Term[] = [];
    for (const t of src) {
      const key = toText(t.exp);
      const coef = this.vast.has(key) ? Infinity : typeof t.coef === "number" ? t.coef : t.coef.toNumber();
      if (coef > 0) out.push({ exp: key === this.blurKey ? this.blur : t.exp, coef });
    }
    for (const t of this.tower) {
      let i = 0;
      while (i < out.length && cmp(out[i].exp, t.exp) > 0) i++;
      if (i < out.length && cmp(out[i].exp, t.exp) === 0) out[i] = t;
      else out.splice(i, 0, t);
    }
    return out;
  }

  /** Shows the crown that a cut at an endless counter opened as endless. */
  private veil(cut: Ord): void {
    const ord = this.battle.ord;
    const low = ord.length > 0 ? ord[ord.length - 1].exp : ZERO;
    if (this.fighter.canopy || this.lifted || !isOne(cut[cut.length - 1].exp) || crown(low) !== STAND_IN) return;
    this.blurKey = toText(low);
    this.blur = [...low.slice(0, -1), { exp: ZERO, coef: ENDLESS }];
  }

  /** Stands the endless runs that a collapsed endless crown leaves behind it. */
  private raise(): void {
    const stem = this.blur.slice(0, -1);
    this.blurKey = "";
    this.tower.length = 0;
    for (let k = TOWER_TO; k >= TOWER_FROM; k--) this.tower.push({ exp: [...stem, { exp: ZERO, coef: k }], coef: Infinity });
  }

  /** Notes the root runs that a cut regrew past exact counting. */
  private mark(before: Battle, after: Battle): void {
    for (const k of this.vast) if (!after.ord.some((t) => toText(t.exp) === k)) this.vast.delete(k);
    if (this.fighter.regrowth.kind !== "lin" || this.fighter.canopy) return;
    const at = this.rules.lull && !before.mark ? new Decimal(this.fighter.n0) : before.n;
    if (at.isFinite() && at.lte(EXACT)) return;
    for (const t of after.ord) {
      const had = before.ord.find((o) => cmp(o.exp, t.exp) === 0);
      if (!had || t.coef > had.coef) this.vast.add(toText(t.exp));
    }
  }

  /** Counts the beat that landed and sounds the rules it set off. */
  private resolve(): void {
    const before = this.from!;
    const after = this.battle;
    this.spell();
    if (after.collapsed) {
      this.collapsed = true;
      this.pale = PALE;
      this.count(false, new Decimal(0));
      return;
    }
    const rested = before.mark !== null && after.mark === null;
    const gained = new Decimal(after.gain).sub(before.gain);
    const neckDone = this.rules.lull ? gained.gt(0) && (rested || this.unfold.kind !== HEADS) : this.unfold.clean && this.unfold.kind !== HEADS;
    this.count(neckDone && Boolean(this.rules.lull), rested ? gained.add(this.n0) : null);
    if (this.fronds.kind >= SWEEP) sound.play("count", this.fronds.cutX);
    if (this.reached) return;
    if (this.rules.torch && this.stumped && this.single && this.unfold.kind === BLOW) sound.play(ABILITY_CUES.torch, this.fronds.cutX);
    if (this.rules.lull && neckDone) this.lullIn = LULL_S;
    if (this.rules.blood && after.regrew > 0) sound.play(ABILITY_CUES.blood);
  }

  /** Lets the counter fall back to its start and shows the banked sum. */
  private lulled(): void {
    this.lullIn = 0;
    sound.play(ABILITY_CUES.lull);
    const html = numText(this.n0);
    if (html !== this.live) {
      this.live = html;
      this.write(html);
      this.countAnim = this.playAnim(this.ui.duel.count, this.countAnim, FALL, FALL_MS);
    }
    if (this.banked === null) return;
    this.setSum(this.banked);
    this.banked = null;
  }

  /** Returns the hydra as an ordinal while its counts are exact. */
  private spelled(): string {
    return this.vast.size === 0 && this.battle.n.isFinite() ? spell(this.battle.ord, " + ") : "";
  }

  private spell(): void {
    this.shape(this.spelled());
  }

  private shape(html: string): void {
    if (html === this.shapeHtml) return;
    this.shapeHtml = html;
    const el = this.ui.duel.shape;
    if (el) el.innerHTML = html;
  }

  private slain(): boolean {
    return isZero(this.battle.ord);
  }

  private fastForward(): void {
    const before = this.battle;
    if (this.winState) {
      this.battle = this.winState;
      this.reached = true;
    }
    for (let k = 0; k < FORWARD && !this.reached && this.battle.ord.length > 0; k++) this.advance(5);
    this.mark(before, this.battle);
    if (this.reached) this.count(false, null);
  }

  private arrive(): void {
    if (!this.target || this.reached) return;
    const s = this.strength();
    if (!s || cmpStrength(s, this.target) < 0) return;
    this.reached = true;
    if (this.winState) this.battle = this.winState;
    else this.finalHtml = strengthHtml(s);
  }

  /** Ends the beats: the hydra stands at the goal it reached, or drains whole. */
  private finish(): void {
    const duel = this.ui.duel;
    const fronds = this.fronds;
    duel.end.hidden = true;
    this.lullIn = 0;
    this.cues.length = 0;
    this.beating = false;
    const before = this.battle;
    const rootBefore = this.terms(before);
    const spBefore = this.lifted ? splitSpire(rootBefore, this.fighter.canopy) : null;
    if (this.target && !this.reached && !this.collapsed) this.fastForward();
    const rest = this.terms(this.battle);
    const spAfter = this.lifted ? splitSpire(rest, this.fighter.canopy) : null;
    const stands = this.reached || rest.length === 0;
    this.sum = "";
    duel.total.textContent = "";
    duel.count.classList.remove("frozen");
    this.spell();
    fronds.armed = false;
    if (this.lifted && spBefore && spAfter) {
      const was = spBefore.promoted ? spBefore.promoted.exp : NONE;
      const left = spAfter.promoted ? spAfter.promoted.exp : NONE;
      fronds.trunkFrom = spBefore.promoted ? 1 : 0;
      fronds.trunkTo = stands && spAfter.promoted ? 1 : 0;
      fronds.setBase(spBefore.outer, stands ? spAfter.outer : NONE, spBefore.loose, stands ? spAfter.loose : 0, false, false);
      if (!stands) fronds.clear(was);
      else if (this.reached && this.battle !== before) fronds.swapTrunk(was, left);
      else this.still();
    } else {
      fronds.trunkFrom = 0;
      fronds.trunkTo = 0;
      if (this.reached && this.battle !== before) fronds.morph(rootBefore, rest);
      else if (!stands) fronds.clear(rest);
      else this.still();
    }
    this.fit();
    this.phase = FINISH;
    this.clock = 0;
    this.span = fronds.kind === IDLE ? STAND_S : fronds.dur;
    if (this.reached) this.reachCount = this.goalAt;
    this.climbFrom = this.goalAt;
  }

  /** Climbs the counter through the passed goals while the hydra drains, then shows the result. */
  private finishing(dt: number): number {
    const duel = this.ui.duel;
    this.clock += dt;
    const t = Math.min(1, this.clock / this.span);
    const steps = Math.min(CLIMB, this.reachCount - this.climbFrom);
    const step = Math.min(steps, Math.floor(t * (steps + 1)));
    const until = this.climbFrom + Math.ceil((step * (this.reachCount - this.climbFrom)) / Math.max(1, steps));
    if (this.goalAt < until) {
      this.setLive(strengthHtml(this.goals[until - 1]));
      this.pass(this.goals[until - 1]);
    }
    if (this.fronds.kind === CLEAR && t >= this.fronds.flip) this.shape("");
    if (t < 1) return t;
    this.phase = HOLD;
    this.clock = 0;
    this.span = this.reached ? WON_HOLD_S : HOLD_S;
    this.write(this.finalHtml);
    this.countAnim = this.playAnim(duel.count, this.countAnim, BUMP, BUMP_MS);
    if (this.gained) duel.goal.classList.add("won");
    duel.verdict.innerHTML = this.verdict;
    if (!this.gained) sound.play("miss");
    return 1;
  }

  private holding(dt: number): number {
    this.clock += dt;
    if (this.clock >= this.span) this.end();
    return 1;
  }

  private end(): void {
    this.active = false;
    this.ui.duel.end.hidden = true;
    this.ui.duel.root.hidden = true;
    this.onDone();
  }

  private strength(): Strength | null {
    return tally(this.rules, this.fighter, this.battle);
  }

  private playAnim(el: HTMLElement, prev: Animation | null, frames: Keyframe[], ms: number): Animation | null {
    prev?.cancel();
    return reducedMotion() ? null : el.animate(frames, ms);
  }

  private setLive(html: string, dropped = false): void {
    this.live = html;
    this.write(html);
    this.countAnim = this.playAnim(this.ui.duel.count, this.countAnim, dropped ? FALL : TICK, dropped ? FALL_MS : TICK_MS);
  }

  private setSum(html: string): void {
    this.sum = html;
    this.ui.duel.total.innerHTML = `Σ ${html}`;
    this.totalAnim = this.playAnim(this.ui.duel.total, this.totalAnim, TICK, TICK_MS);
  }

  private write(html: string): void {
    const el = this.ui.duel.count;
    el.style.fontSize = "";
    el.innerHTML = html;
    const width = Math.max(el.offsetWidth, el.scrollWidth);
    if (width > this.room && this.room > 0) el.style.fontSize = `${(parseFloat(getComputedStyle(el).fontSize) * this.room) / width}px`;
  }

  private count(lulling: boolean, peak: Decimal | null): void {
    const s = this.strength();
    const html = s ? strengthHtml(s) : "…";
    const state = this.battle;
    const split = Boolean(this.rules.lull || this.fighter.canopy || this.rules.blood);
    const curVal = peak ?? new Decimal(this.rules.lull && !state.mark ? this.n0 : state.n);
    const curNum = curVal.isFinite() ? curVal.toNumber() : Infinity;
    const dropped = Boolean(this.rules.blood && curNum < this.prevLiveN);
    this.prevLiveN = curNum;
    const live = !split ? html : curVal.isFinite() ? bigText(curVal) : this.live;
    const moved = html !== (split ? this.banked || this.sum || numText(this.n0) : this.live);
    if (live !== this.live) this.setLive(live, dropped);
    if (split && moved) {
      if (lulling) this.banked = html;
      else this.setSum(html);
    }
    if (s) this.pass(s);
  }

  private pass(s: Strength): void {
    const from = this.goalAt;
    let fresh = false;
    for (; this.goalAt < this.goals.length && cmpStrength(s, this.goals[this.goalAt]) >= 0; this.goalAt++) fresh ||= this.won[this.goalAt];
    if (this.goalAt === from) return;
    if (fresh) this.ui.duel.goal.classList.add("won");
    sound.play(fresh ? "win" : "goal");
    if (this.sum) this.totalAnim = this.playAnim(this.ui.duel.total, this.totalAnim, BUMP, BUMP_MS);
    else this.countAnim = this.playAnim(this.ui.duel.count, this.countAnim, BUMP, BUMP_MS);
  }
}
