import { Container, Sprite } from "pixi.js";
import { OPPONENTS, REGROWTH, SOLARIZED, VIEW } from "../config";
import { DuelResult, fighter, hydraOrd } from "../game/arena";
import { psiMode } from "../game/rules";
import type { State } from "../game/state";
import { Regrowth, Style, strengthHtml, weaken } from "../math/battle";
import { numText } from "../math/magnitude";
import { Ord, fund, isSucc, isZero, natSum, pred } from "../math/ordinal";
import { psiTree } from "../math/psi";
import type { Ui } from "../ui/ui";
import type { Fx } from "./fx";
import type { HydraView } from "./hydra";
import type { Textures } from "./textures";
import { TreeBuf, buildOrd, buildPsi } from "./tree";

interface Frame {
  ord: Ord;
  n: number;
  regrew: number;
}

const TINT: Record<Style, number> = {
  hercules: SOLARIZED.red,
  orpheus: SOLARIZED.blue,
  iolaus: SOLARIZED.orange,
  medea: SOLARIZED.violet,
  apollo: SOLARIZED.yellow,
};

const COPY_CAP = 5;
const HOLD_MS = 1500;

function copies(r: Regrowth, n: number): number {
  return r.kind === "const" ? r.c : r.kind === "lin" ? n : Math.pow(2, Math.min(n, 40));
}

/** Applies one blow of the opponent's style to the ordinal for display. */
export function visualStep(ord: Ord, n: number, style: Style, regrowth: Regrowth): Frame {
  const i = style === "apollo" ? 0 : ord.length - 1;
  const t = ord[i];
  const rest = ord.slice();
  if (t.coef > 1) rest[i] = { exp: t.exp, coef: t.coef - 1 };
  else rest.splice(i, 1);
  if (isZero(t.exp)) return { ord: rest, n: n + 1, regrew: 0 };
  if (style === "iolaus" && isSucc(t.exp)) return { ord: natSum(rest, [{ exp: pred(t.exp), coef: 1 }]), n: n + 1, regrew: 0 };
  const r = copies(regrowth, n);
  return { ord: natSum(rest, fund([{ exp: t.exp, coef: 1 }], r)), n, regrew: r };
}

export class DuelShow {
  active = false;
  private readonly layer = new Container();
  private readonly foe = new Container();
  private readonly foeDisc: Sprite;
  private readonly foeEmblem: Sprite;
  private readonly wand: Sprite;
  private readonly buf = new TreeBuf();
  private readonly badge = document.createElement("div");
  private frames: Frame[] = [];
  private style: Style = "hercules";
  private regrowth: Regrowth = { kind: "lin" };
  private psi = false;
  private psiOrd = 0;
  private step = 0;
  private clock = 0;
  private phase: "steps" | "finish" | "hold" = "steps";
  private struck = false;
  private popped = 0;
  private finalHtml = "";
  private verdict = "";
  private wandX = 0;
  private wandY = 0;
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
    this.foeDisc = this.sprite(tex.disc, this.foe);
    const face = this.sprite(tex.face, this.foe);
    this.foeEmblem = this.sprite(tex.emblems[0], this.foe);
    this.foeDisc.scale.set(34 / 124);
    face.scale.set(34 / 128);
    this.foeEmblem.scale.set(0.3);
    this.foeEmblem.position.set(30, -30);
    this.wand = this.sprite(tex.wand, this.layer);
    this.layer.addChild(this.foe);
    this.layer.visible = false;
    parent.addChild(this.layer);
    this.badge.className = "badge";
    this.badge.hidden = true;
    document.body.append(this.badge);
  }

  private sprite(texture: Textures["disc"], parent: Container): Sprite {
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
    this.frames = [{ ord: this.psi ? [] : hydraOrd(s), n: f.n0, regrew: 0 }];
    if (!this.psi) {
      for (let i = 0; i < VIEW.duelSteps; i++) {
        const last = this.frames[this.frames.length - 1];
        if (isZero(last.ord)) break;
        this.frames.push(visualStep(last.ord, last.n, this.style, this.regrowth));
      }
    }
    this.step = 0;
    this.clock = 0;
    this.phase = this.frames.length > 1 ? "steps" : "finish";
    this.struck = false;
    this.popped = 0;
    this.onDone = onDone;
    this.finalHtml = strengthHtml(result.strength, f.n0);
    const won = result.after - result.before;
    const perks = result.perks.length ? ` · perk unlocked` : "";
    this.verdict = won > 0 ? `Tier ${result.after} reached · +${result.laurels} Laurel${result.laurels === 1 ? "" : "s"}${perks}` : "No new tier";
    this.tint = TINT[this.style];
    this.foeDisc.tint = this.tint;
    this.foeEmblem.texture = this.tex.emblems[OPPONENTS.indexOf(spec)];
    this.foeEmblem.tint = SOLARIZED.base02;
    this.wand.tint = this.tint;
    const vp = this.ui.viewport();
    this.homeX = vp.x + vp.w - 70;
    this.homeY = vp.y + vp.h * 0.42;
    this.wandX = this.homeX - 40;
    this.wandY = this.homeY;
    this.layer.visible = true;
    this.active = true;
    this.ui.duel.root.hidden = false;
    this.ui.duel.who.textContent = `${spec.name} · regrowth ${REGROWTH.find((r) => r.value === f.regrowth)?.label ?? ""}`;
    this.ui.duel.count.textContent = numText(f.n0);
    this.ui.duel.verdict.textContent = "";
    this.show(0);
  }

  private show(i: number): void {
    if (this.psi) buildPsi(this.buf, psiTree(this.psiOrd));
    else buildOrd(this.buf, this.frames[i].ord, COPY_CAP, this.style === "apollo");
    this.view.apply(this.buf);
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
    let goalX = this.homeX - 46;
    let goalY = this.homeY + 8;
    const countRect = this.ui.duel.count.getBoundingClientRect();
    const cx = countRect.left + countRect.width / 2;
    const cy = countRect.top + countRect.height / 2;

    if (this.phase === "steps") {
      const focus = this.buf.focus;
      if (focus > 0 && !this.struck) {
        goalX = this.view.screenX(focus);
        goalY = this.view.screenY(focus);
      }
      if (!this.struck && this.clock >= VIEW.duelStepMs * 0.55) {
        this.struck = true;
        const next = this.frames[this.step + 1];
        if (focus > 0) this.fx.pop(this.view.screenX(focus), this.view.screenY(focus), 30, this.tint, cx, cy, 5);
        this.view.kick(1.4);
        this.show(this.step + 1);
        this.ui.duel.count.textContent = numText(next.n);
        this.badge.hidden = next.regrew <= 1;
        if (next.regrew > 1) {
          this.badge.textContent = `×${numText(next.regrew)}`;
          this.badge.style.left = `${goalX}px`;
          this.badge.style.top = `${goalY}px`;
        }
      }
      if (this.clock >= VIEW.duelStepMs) {
        this.clock = 0;
        this.struck = false;
        this.step++;
        if (this.step >= this.frames.length - 1) {
          this.phase = "finish";
          this.badge.hidden = true;
          this.view.collectHeads();
        }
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
    const ease = 1 - Math.exp(-dt * 16);
    this.wandX += (goalX - this.wandX) * ease;
    this.wandY += (goalY - this.wandY) * ease;
    this.wand.position.set(this.wandX, this.wandY);
    this.wand.rotation = time * 2.4;
    this.wand.scale.set(0.2 + (this.struck ? 0.05 : 0));
  }
}
