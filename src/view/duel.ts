import { Container, Sprite, Texture } from "pixi.js";
import { OPPONENTS, REGROWTH, SOLARIZED, VIEW } from "../config";
import { DuelResult, fighter, hydraOrd } from "../game/arena";
import { psiMode } from "../game/rules";
import type { State } from "../game/state";
import { Battle, Regrowth, Style, shown, strengthHtml, strike, weaken } from "../math/battle";
import { numText } from "../math/magnitude";
import { isZero } from "../math/ordinal";
import { psiTree } from "../math/psi";
import type { Ui } from "../ui/ui";
import type { Fx } from "./fx";
import type { HydraView } from "./hydra";
import { Textures, mix } from "./textures";
import { TreeBuf, buildOrd, buildPsi } from "./tree";

const TINT: Record<Style, number> = {
  hercules: SOLARIZED.red,
  orpheus: SOLARIZED.blue,
  iolaus: SOLARIZED.orange,
  medea: SOLARIZED.violet,
  apollo: SOLARIZED.yellow,
};

const COPY_CAP = 12;
const HOLD_MS = 1500;
const TOKEN = 32;
const DISC = 124;
const AIMED: Record<Style, boolean> = { hercules: true, orpheus: false, iolaus: false, medea: false, apollo: true };

export class DuelShow {
  active = false;
  private readonly layer = new Container();
  private readonly foe = new Container();
  private readonly token: Sprite;
  private readonly glyph: Sprite;
  private readonly tool: Sprite;
  private readonly buf = new TreeBuf();
  private readonly badge = document.createElement("div");
  private battle: Battle = { ord: [], n: 0, regrew: 0, gain: 0, mark: null };
  private n0 = 0;
  private elapsed = 0;
  private gap: number = VIEW.duelStepMs;
  private batch = 1;
  private budget = 0;
  private goals: number[] = [];
  private won: boolean[] = [];
  private goalAt = 0;
  private style: Style = "hercules";
  private regrowth: Regrowth = { kind: "lin" };
  private psi = false;
  private psiOrd = 0;
  private clock = 0;
  private phase: "steps" | "finish" | "hold" = "steps";
  private struck = false;
  private popped = 0;
  private finalHtml = "";
  private verdict = "";
  private toolX = 0;
  private toolY = 0;
  private punch = 0;
  private bg: number = SOLARIZED.base3;
  private homeX = 0;
  private homeY = 0;
  private tint = 0xffffff;
  private onDone: () => void = () => undefined;

  constructor(
    private readonly view: HydraView,
    private readonly fx: Fx,
    private readonly tex: Textures,
    private readonly ui: Ui,
    parent: Container,
  ) {
    this.token = this.sprite(tex.disc, this.foe);
    this.glyph = this.sprite(tex.emblems[0], this.foe);
    this.token.scale.set(TOKEN / DISC);
    this.glyph.scale.set((TOKEN * 1.45) / 128);
    this.layer.addChild(this.foe);
    this.tool = this.sprite(tex.emblems[0], this.layer);
    this.layer.visible = false;
    parent.addChild(this.layer);
    this.badge.className = "badge";
    this.badge.hidden = true;
    document.body.append(this.badge);
  }

  get lookX(): number {
    return this.toolX;
  }

  get lookY(): number {
    return this.toolY;
  }

  setTheme(dark: boolean): void {
    this.bg = dark ? SOLARIZED.base03 : SOLARIZED.base3;
    this.glyph.tint = this.bg;
  }

  private sprite(texture: Texture, parent: Container): Sprite {
    const s = new Sprite(texture);
    s.anchor.set(0.5);
    parent.addChild(s);
    return s;
  }

  start(s: State, result: DuelResult, onDone: () => void): void {
    const spec = OPPONENTS.find((o) => o.id === result.style)!;
    const f = fighter(s);
    this.style = result.style;
    this.regrowth = result.style === "medea" ? weaken(f.regrowth, REGROWTH.map((r) => r.value)) : f.regrowth;
    this.psi = psiMode(s);
    this.psiOrd = s.ord;
    this.n0 = f.n0;
    this.battle = { ord: this.psi ? [] : hydraOrd(s), n: f.n0, regrew: 0, gain: 0, mark: null };
    let learned = 0;
    for (const o of OPPONENTS) learned += s.arena.tiers[o.id];
    const [short, long] = VIEW.duelBudgetMs;
    this.budget = short + (long - short) * Math.max(0, 1 - learned / VIEW.duelLearnTiers);
    this.goals = [];
    this.won = [];
    spec.tiers.forEach((tier, i) => {
      if (typeof tier.goal !== "number" || tier.goal <= f.n0) return;
      this.goals.push(tier.goal);
      this.won.push(i >= result.before && i < result.after);
    });
    this.goalAt = 0;
    this.elapsed = 0;
    this.gap = VIEW.duelStepMs;
    this.batch = 1;
    this.clock = 0;
    this.phase = isZero(this.battle.ord) ? "finish" : "steps";
    this.struck = false;
    this.popped = 0;
    this.onDone = onDone;
    this.finalHtml = strengthHtml(result.strength, f.n0);
    const won = result.after > result.before ? ` · +${result.laurels} Laurel${result.laurels === 1 ? "" : "s"}` : "";
    this.verdict = `${result.after}/${spec.tiers.length}${won}${result.perks.length ? " · ◆" : ""}`;
    this.tint = TINT[this.style];
    this.token.tint = this.tint;
    this.glyph.texture = this.tool.texture = this.tex.emblems[OPPONENTS.indexOf(spec)];
    this.glyph.tint = this.bg;
    const vp = this.ui.viewport();
    this.homeX = vp.x + vp.w - 70;
    this.homeY = vp.y + vp.h * 0.42;
    this.toolX = this.homeX;
    this.toolY = this.homeY;
    this.punch = 0;
    this.layer.visible = true;
    this.active = true;
    this.ui.duel.root.hidden = false;
    this.ui.duel.who.textContent = `${spec.name} · r(n) = ${REGROWTH.find((r) => r.value === f.regrowth)?.label ?? ""}`;
    this.ui.duel.count.textContent = numText(f.n0);
    this.ui.duel.verdict.textContent = "";
    this.show();
  }

  /** Speeds the remaining battle up. */
  hurry(): void {
    if (this.phase !== "steps") return;
    this.budget = Math.min(this.budget, this.elapsed + VIEW.duelHurryMs);
    this.batch = Math.max(this.batch, 4);
  }

  /** Jumps to the result, or closes the result. */
  skip(): void {
    if (this.phase === "steps") this.finish();
    else if (this.phase === "hold") this.clock = HOLD_MS;
  }

  private finish(): void {
    this.phase = "finish";
    this.badge.hidden = true;
    this.clock = isZero(this.battle.ord) ? VIEW.duelFinishMs : 0;
    this.view.collectHeads();
  }

  private show(): void {
    if (this.psi) buildPsi(this.buf, psiTree(this.psiOrd));
    else buildOrd(this.buf, this.battle.ord, COPY_CAP, this.style === "apollo");
    this.view.apply(this.buf);
  }

  private count(cx: number, cy: number): void {
    const c = shown(this.battle, this.style, this.n0);
    this.ui.duel.count.textContent = numText(c);
    let passed = false;
    for (; this.goalAt < this.goals.length && c >= this.goals[this.goalAt]; this.goalAt++) {
      const fresh = this.won[this.goalAt];
      this.fx.ring(cx, cy, fresh ? 130 : 70, fresh ? SOLARIZED.green : this.tint);
      passed = true;
    }
    if (passed) this.ui.duel.count.animate([{ transform: "scale(1.3)" }, { transform: "scale(1)" }], 280);
  }

  private end(): void {
    this.active = false;
    this.layer.visible = false;
    this.badge.hidden = true;
    this.ui.duel.root.hidden = true;
    this.onDone();
  }

  update(dt: number, time: number): void {
    if (!this.active) return;
    this.clock += dt * 1000;
    this.foe.position.set(this.homeX, this.homeY + Math.sin(time * 3) * 6);
    this.punch = Math.max(0, this.punch - dt * 4);
    const bob = Math.sin(time * 3) * 6;
    let goalX = this.homeX;
    let goalY = this.homeY + bob;
    const countRect = this.ui.duel.count.getBoundingClientRect();
    const cx = countRect.left + countRect.width / 2;
    const cy = countRect.top + countRect.height / 2;

    if (this.phase === "steps") {
      this.elapsed += dt * 1000;
      const quick = this.gap < 200;
      const focus = this.buf.focus;
      if (focus > 0 && (!this.struck || quick)) {
        goalX = this.view.screenX(focus);
        goalY = this.view.screenY(focus);
      }
      if (!this.struck && this.clock >= this.gap * 0.55) {
        this.struck = true;
        this.punch = 1;
        if (focus > 0) this.fx.pop(this.view.screenX(focus), this.view.screenY(focus), 30, this.tint, cx, cy, quick ? 1 : 5);
        for (let left = this.batch, work = VIEW.duelWork; left > 0 && work > 0 && !isZero(this.battle.ord); work--) {
          const before = shown(this.battle, this.style, this.n0);
          this.battle = strike(this.battle, this.style, this.regrowth, this.n0, Math.max(1, Math.floor(left)));
          left -= Math.max(1, shown(this.battle, this.style, this.n0) - before);
        }
        this.view.kick(quick ? 0.5 : 1.4);
        this.show();
        this.count(cx, cy);
        const regrew = this.battle.regrew;
        this.badge.hidden = quick || regrew <= 1;
        if (!this.badge.hidden) {
          this.badge.textContent = `×${numText(regrew)}`;
          this.badge.style.left = `${goalX}px`;
          this.badge.style.top = `${goalY}px`;
        }
      }
      if (this.clock >= this.gap) {
        this.clock = 0;
        this.struck = false;
        this.gap = Math.max(VIEW.duelMinMs, this.gap * VIEW.duelDecay);
        if (this.elapsed > this.budget * VIEW.duelRush) this.batch *= VIEW.duelBatchGrow;
        if (isZero(this.battle.ord) || this.elapsed >= this.budget) this.finish();
      }
    } else if (this.phase === "finish") {
      if (this.clock === dt * 1000 && this.view.popCount === 0) this.view.collectHeads();
      const due = Math.min(this.view.popCount, Math.floor((this.clock / (VIEW.duelFinishMs * 0.7)) * this.view.popCount) + 1);
      for (; this.popped < due; this.popped++) {
        const i = this.view.popCount - 1 - this.popped;
        this.fx.pop(this.view.popX[i], this.view.popY[i], 26, this.view.popTint[i], cx, cy, 2);
      }
      if (this.clock >= VIEW.duelFinishMs * 0.5 && this.buf.count > 1) {
        this.buf.reset();
        this.buf.layout();
        this.view.apply(this.buf);
      }
      if (this.clock >= VIEW.duelFinishMs) {
        this.phase = "hold";
        this.clock = 0;
        this.ui.duel.count.innerHTML = this.finalHtml;
        this.ui.duel.verdict.textContent = this.verdict;
        this.fx.ring(cx, cy, 90, this.tint);
      } else {
        this.ui.duel.count.textContent = "…";
      }
    } else if (this.clock >= HOLD_MS) {
      this.end();
      return;
    }
    const ease = 1 - Math.exp(-dt * 14);
    const dx = goalX - this.toolX;
    const dy = goalY - this.toolY;
    this.toolX += dx * ease;
    this.toolY += dy * ease;
    const hx = this.toolX - this.homeX;
    const hy = this.toolY - this.homeY - bob;
    const away = Math.min(1, Math.sqrt(hx * hx + hy * hy) / (TOKEN * 1.5));
    this.glyph.alpha = 1 - 0.7 * away;
    this.tool.visible = away > 0.02;
    this.tool.position.set(this.toolX, this.toolY);
    this.tool.tint = mix(this.bg, this.tint, away);
    this.tool.scale.set(((TOKEN * 1.45) / 128) * (1 - 0.25 * away + 0.35 * this.punch));
    const aim = (Math.atan2(hy, hx) + Math.PI / 4) * away;
    this.tool.rotation = AIMED[this.style] ? aim - this.punch * 0.9 : Math.sin(time * 9) * 0.25 * away;
  }
}
