import Decimal from "break_eternity.js";
import { Container, type Sprite } from "pixi.js";
import { sound } from "../audio/sound";
import { ABILITY_CUES, ASPECTS, type Cue, OPPONENTS, PERKS, ROLE, type RuleId, SOLARIZED, type TierSpec, VIEW } from "../config";
import { type DuelResult, goalStrength, opponent, regrowthLabel } from "../game/arena";
import { BLOW, type Battle, type Fighter, HEADS, type Rules, type Strength, cmpStrength, seek, strengthHtml, tally } from "../math/battle";
import { bigText, numText } from "../math/magnitude";
import { type Ord, type Term, isOne, isZero } from "../math/ordinal";
import { ICON, goalHtml, rewardHtml } from "../ui/format";
import type { Ui } from "../ui/ui";
import { CLEAR, Fronds, IDLE, RUSH, SWEEP } from "./frond";
import type { HydraView } from "./hydra";
import { Palette } from "./palette";
import { FULL, Plan, RATE_MAX, WHOLE, paceRate, splitSpire } from "./plan";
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
const SWEEP_S = 1.25;
const CLEAR_S = 1.9;
const HURRY_S = 3.5;
const RATE_TAIL = 8;
const TAIL_S = 4;
const MIN_LEFT_S = 0.25;
const GRACE_S = 0.4;
const BEATS_PER_FRAME = 6;
const SCOUT_STEPS = 240;
const SCOUT_MS = 2;
const SCOUT_TOTAL_MS = 250;
const SCOUT_BEATS = 4000;
const HOLD_FROM = 6;
const HOLD_FULL = 12;
const QUIET_S = 0.07;
const LOUD_RATE = 4;
const CLIMB = 4;
const COUNT_PAD = 28;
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
  private readonly plan = new Plan();
  private readonly scout = new Plan();
  private readonly shadow = new Fronds();
  private readonly cues: Cue[] = [];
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
  private hurried = false;
  /** Whether the look-ahead has ended, and whether every beat fits the time left. */
  private judged = false;
  private fits = false;
  /** Beat seconds of the whole duel at rate 1, and of the beats begun. */
  private total = 0;
  private played = 0;
  private scoutMs = 0;
  private scoutBeats = 0;
  private rate = 1;
  private refit = false;
  private quiet = 0;
  private beating = false;
  private struck = false;
  private flipped = false;
  private cueIn = 0;
  private lullIn = 0;
  private shapeHtml = "";
  private fighter: Fighter = { ord: [], term: null, label: "", n0: 0, rawN0: 0, regrowth: { kind: "lin" }, aspects: [], brood: 0, divisor: 1, canopy: false, pulse: false };
  private target: Strength | null = null;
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
    const tier = result.after > result.before ? spec.tiers[result.before] : undefined;
    this.target = tier ? goalStrength(tier.goal) : null;
    const first: Battle = { ord: f.ord, n: new Decimal(f.n0), regrew: 0, gain: new Decimal(0), mark: null };
    this.plan.start(f, this.rules, this.target, this.target?.kind === "num" ? seek(first, this.rules, f, this.target.mag) : null);
    this.scout.copy(this.plan);
    this.goals = [];
    this.won = [];
    this.ladderGoals(spec.tiers, result.before, result.after);
    this.goalAt = 0;
    const end = this.target ?? result.strength;
    this.reachCount = this.goals.filter((g) => cmpStrength(end, g) >= 0).length;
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
    const fronds = this.fronds;
    for (const stage of [fronds, this.shadow]) {
      this.plan.pose(stage);
      stage.reset();
      stage.hydria = f.pulse;
      stage.aegis = f.aspects.includes("aegis");
    }
    fronds.armed = !over;
    fronds.rise = 0;
    this.plan.still(fronds);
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
    this.hurried = false;
    this.judged = over;
    this.fits = false;
    this.total = 0;
    this.played = 0;
    this.scoutMs = 0;
    this.scoutBeats = 0;
    fronds.hold = 0;
    this.rate = 1;
    this.refit = false;
    this.quiet = 0;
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

  /** Shortens the rest of the duel; a second call ends the beats. */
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

  /** Advances consecutive duel beats continuously at the playback rate. */
  private blows(dt: number): number {
    const fronds = this.fronds;
    this.elapsed += dt * 1000;
    this.quiet -= dt;
    this.timers(dt);
    this.look();
    if (!this.beating) {
      this.wait -= dt;
      if (this.wait <= 0) this.next();
    } else this.clock += dt * this.rate;
    for (let i = 0; this.beating; i++) {
      const t = Math.min(1, this.clock / fronds.dur);
      if (!this.struck && t >= fronds.hit && fronds.kind !== IDLE) {
        this.struck = true;
        this.tokenPulse = 1;
        if (this.quiet <= 0) {
          this.quiet = QUIET_S;
          sound.play("strike", fronds.cutX, 0, fronds.kind >= SWEEP ? 0.97 : 0.91);
          sound.play("cut", fronds.cutX, this.plan.pitch);
        }
      }
      if (fronds.kind === RUSH && this.lines.length > 0) this.shape(this.lines[Math.min(this.lines.length - 1, Math.floor(fronds.chainShare(t) * this.lines.length))]);
      if (!this.flipped && t >= fronds.flip) {
        this.flipped = true;
        this.resolve();
      }
      if (this.clock < fronds.dur) break;
      if (this.plan.over || this.collapsed) {
        this.beating = false;
        this.plan.still(fronds);
        this.finish();
        return 0;
      }
      this.next(i < BEATS_PER_FRAME ? this.clock - fronds.dur : 0);
    }
    if (this.refit) {
      this.refit = false;
      this.fit();
    }
    return this.beating && fronds.dur > 0 ? Math.min(1, this.clock / fronds.dur) : 0;
  }

  /** Plays the opening cues in turn and lets a lulled counter fall. */
  private timers(dt: number): void {
    if (this.cues.length > 0 && (this.cueIn -= dt) <= 0) {
      sound.play(this.cues.shift()!);
      this.cueIn = CUE_S;
    }
    if (this.lullIn > 0 && (this.lullIn -= dt) <= 0) this.lulled();
  }

  /** Looks ahead through the duel until it ends or cannot fit the time left. */
  private look(): void {
    if (this.judged) return;
    const horizon = RATE_MAX * (this.endAt - this.elapsed / 1000 - Math.max(0, this.wait));
    const from = performance.now();
    for (let i = 0; i < SCOUT_STEPS && !this.judged; i++) {
      if (!this.scout.step(this.shadow)) {
        this.judged = true;
        this.fits = this.total <= horizon;
      } else if ((this.total += this.shadow.dur) > horizon || ++this.scoutBeats > SCOUT_BEATS) this.judged = true;
      if ((i & 3) === 3 && performance.now() - from > SCOUT_MS) break;
    }
    this.scoutMs += performance.now() - from;
    if (this.scoutMs > SCOUT_TOTAL_MS) this.judged = true;
  }

  /** Advances the battle by one beat and starts its motion. */
  private next(carry = 0): void {
    const plan = this.plan;
    const fronds = this.fronds;
    const left = Math.max(this.endAt - this.elapsed / 1000, MIN_LEFT_S);
    const rest = this.total - this.played;
    if (this.fits && rest > left * RATE_MAX * 2) this.fits = false;
    let group = 1;
    const climb = 1 + (RATE_MAX - 1) * Math.min(1, this.elapsed / 1000 / Math.max(1, this.endAt - TAIL_S));
    this.rate = this.fits ? paceRate(rest, left, this.endAt) : this.judged ? climb : Math.min(climb, paceRate(rest, left, this.endAt));
    if (this.judged && !this.fits) {
      const tail = (plan.cost() * SWEEP_S) / RATE_TAIL;
      plan.level = left <= Math.min(TAIL_S, tail) ? WHOLE : FULL;
      if (plan.level === WHOLE) {
        group = Math.max(1, Math.ceil(tail / left));
        this.rate = Math.max(1, (RATE_TAIL * tail) / group / left);
      }
    }
    if (this.endAt - this.elapsed / 1000 < -GRACE_S || !plan.step(fronds, group)) return this.finish();
    this.played += fronds.dur;
    fronds.hold = Math.max(0, Math.min(1, (this.rate - HOLD_FROM) / (HOLD_FULL - HOLD_FROM)));
    if (plan.won) this.finalHtml = strengthHtml(plan.won);
    this.lines.length = 0;
    if (fronds.kind === RUSH) for (const ord of plan.passed) this.lines.push(ord ? spell(ord, " + ") : "");
    this.refit = true;
    this.beating = true;
    this.clock = carry;
    this.struck = false;
    this.flipped = false;
  }

  /** Counts the beat that landed and sounds the rules it set off. */
  private resolve(): void {
    const plan = this.plan;
    const before = plan.from!;
    const after = plan.battle;
    this.spell();
    if (after.collapsed) {
      this.collapsed = true;
      this.pale = PALE;
      this.count(false, new Decimal(0));
      return;
    }
    const rested = before.mark !== null && after.mark === null;
    const gained = new Decimal(after.gain).sub(before.gain);
    const neckDone = this.rules.lull ? gained.gt(0) && (rested || plan.kind !== HEADS) : plan.clean && plan.kind !== HEADS;
    this.count(neckDone && Boolean(this.rules.lull), rested ? gained.add(this.n0) : null);
    if (plan.reached || this.rate > LOUD_RATE) return;
    if (this.fronds.kind >= SWEEP) sound.play("count", this.fronds.cutX);
    if (this.rules.torch && plan.stumped && plan.single && plan.kind === BLOW) sound.play(ABILITY_CUES.torch, this.fronds.cutX);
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
    return this.plan.exact ? spell(this.plan.battle.ord, " + ") : "";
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
    return isZero(this.plan.battle.ord);
  }

  /** Ends the beats: the hydra stands at the goal it reached, or drains whole. */
  private finish(): void {
    const duel = this.ui.duel;
    const fronds = this.fronds;
    const plan = this.plan;
    duel.end.hidden = true;
    this.lullIn = 0;
    this.cues.length = 0;
    this.beating = false;
    const lifted = plan.lifted;
    const canopy = this.fighter.canopy;
    const before = plan.battle;
    const rootBefore = plan.terms(before);
    const spBefore = lifted ? splitSpire(rootBefore, canopy) : null;
    if (this.target && !plan.reached && !this.collapsed) {
      plan.forward();
      if (plan.reached) this.count(false, null);
    }
    const rest = plan.terms(plan.battle);
    const spAfter = lifted ? splitSpire(rest, canopy) : null;
    const stands = plan.reached || rest.length === 0;
    this.sum = "";
    duel.total.textContent = "";
    duel.count.classList.remove("frozen");
    this.spell();
    fronds.armed = false;
    fronds.hold = 0;
    if (spBefore && spAfter) {
      const was = spBefore.promoted ? spBefore.promoted.exp : NONE;
      const left = spAfter.promoted ? spAfter.promoted.exp : NONE;
      fronds.trunkFrom = spBefore.promoted ? 1 : 0;
      fronds.trunkTo = stands && spAfter.promoted ? 1 : 0;
      fronds.setBase(spBefore.outer, stands ? spAfter.outer : NONE, spBefore.loose, stands ? spAfter.loose : 0, false, false);
      if (!stands) this.raze(was);
      else if (plan.reached && plan.battle !== before) fronds.swapTrunk(was, left);
      else plan.still(fronds);
    } else {
      fronds.trunkFrom = 0;
      fronds.trunkTo = 0;
      if (plan.reached && plan.battle !== before) fronds.morph(rootBefore, rest);
      else if (!stands) this.raze(rest);
      else plan.still(fronds);
    }
    this.fit();
    this.phase = FINISH;
    this.clock = 0;
    this.span = fronds.kind === IDLE ? STAND_S : fronds.dur;
    if (plan.reached) this.reachCount = this.goalAt;
    this.climbFrom = this.goalAt;
  }

  /** Drains the hydra that is left: under the blade, or in place after a collapse. */
  private raze(runs: readonly Term[]): void {
    this.fronds.armed = !this.collapsed;
    if (this.collapsed) this.fronds.clear(runs);
    else this.plan.raze(this.fronds);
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
    this.span = this.plan.reached ? WON_HOLD_S : HOLD_S;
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
    return tally(this.rules, this.fighter, this.plan.battle);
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
    const state = this.plan.battle;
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
