import { BitmapText, Container, Graphics, NineSliceSprite, type Sprite } from "pixi.js";
import { type PuzzleSpec, ROLE, SOLARIZED, VIEW } from "../../config";
import { type Side, aim, slain } from "../../game/puzzles";
import type { PuzzleOverlay } from "../../ui/contract";
import { replay, setClass, setShown, setText } from "../../ui/dom";
import { reducedMotion, replayAnim } from "../anim";
import { Spring } from "../spring";
import { DISC_RADIUS, EMBLEM_SIZE, GLOW_SIZE, PILL_RADIUS, RING_RADIUS, type Textures, centered } from "../textures";
import { FOLD, FOLD2, PuzzleBoard } from "./board";

const TAG_SCALE = 0.62;
const TAG_PAD = 7;
export const TOKEN = 30;
const HOME_INSET = 64;
const HOME_HEIGHT = 0.36;
const SOLVED = "Solved";
const MISSED = "Missed";
const SPENT = "Out of cuts";
const OVERGROWN = "Overgrown";
const TICK: Keyframe[] = [{ transform: "scale(1.16)" }, { transform: "scale(1)" }];
const FALL: Keyframe[] = [{ transform: "translateY(-0.4em) scale(1.2)", opacity: 0.35 }, { transform: "none", opacity: 1 }];

/** Marks around the foe hydras and the overlay: portals, polarity, aim tag, Crab token, badge, and counters. */
export class PuzzleMarks extends PuzzleBoard {
  private readonly portalArc = new Graphics();
  private readonly portalInGlow: Sprite;
  private readonly portalOutGlow: Sprite;
  private readonly portalInRing: Sprite;
  private readonly portalOutRing: Sprite;
  private readonly plusMark: Sprite;
  private readonly minusMark: Sprite;
  protected readonly ring: Sprite;
  protected readonly tag = new Container();
  private readonly tagPill: NineSliceSprite;
  private readonly tagText: BitmapText;
  private tagKey = "";
  protected readonly crab = new Container();
  private readonly crabDisc: Sprite;
  private readonly crabGlyph: Sprite;
  protected readonly badge = document.createElement("div");
  protected readonly cx = new Spring();
  protected readonly cy = new Spring();
  protected homeX = 0;
  protected homeY = 0;
  private dark = false;
  protected sweeping = false;
  protected judged = false;
  protected shown = 0;
  protected prevDisplay = -1;
  protected prevBank = -1;
  protected written = "";
  protected pipsKey = "";
  protected countAnim: Animation | null = null;
  private totalAnim: Animation | null = null;

  constructor(tex: Textures, protected readonly overlay: PuzzleOverlay) {
    super(tex);
    this.layer.addChild(this.portalArc);
    this.portalInGlow = centered(tex.glow, this.layer);
    this.portalInGlow.tint = SOLARIZED.blue;
    this.portalOutGlow = centered(tex.glow, this.layer);
    this.portalOutGlow.tint = ROLE.currency;
    this.portalInRing = centered(tex.ring, this.layer);
    this.portalInRing.tint = SOLARIZED.blue;
    this.portalOutRing = centered(tex.ring, this.layer);
    this.portalOutRing.tint = ROLE.currency;
    this.plusMark = centered(tex.plus, this.layer);
    this.minusMark = centered(tex.minus, this.layer);
    this.ring = centered(tex.ring, this.layer);
    this.ring.tint = SOLARIZED.blue;
    this.tagPill = new NineSliceSprite({ texture: tex.pill, leftWidth: PILL_RADIUS, rightWidth: PILL_RADIUS, topHeight: PILL_RADIUS, bottomHeight: PILL_RADIUS });
    this.tagPill.pivot.set(0, PILL_RADIUS);
    this.tagPill.scale.set(TAG_SCALE);
    this.tagText = new BitmapText({ text: "", style: { fontFamily: "sans-serif", fontSize: 13, fontWeight: "800", fill: 0xffffff } });
    this.tagText.anchor.set(0, 0.5);
    this.tag.addChild(this.tagPill, this.tagText);
    this.tag.visible = false;
    this.layer.addChild(this.tag);
    this.crabDisc = centered(tex.disc, this.crab);
    this.crabDisc.tint = ROLE.foe;
    this.crabDisc.scale.set(TOKEN / DISC_RADIUS);
    this.crabGlyph = centered(tex.pincer, this.crab);
    this.crabGlyph.scale.set((TOKEN * 1.4) / EMBLEM_SIZE);
    this.layer.addChild(this.crab);
    this.hideDecor();
    this.world.visible = this.layer.visible = false;
    this.badge.className = "badge foe-badge";
    this.badge.hidden = true;
    document.body.append(this.badge);
  }

  protected hideDecor(): void {
    this.portalArc.clear();
    this.portalInGlow.visible = this.portalOutGlow.visible = false;
    this.portalInRing.visible = this.portalOutRing.visible = false;
    this.plusMark.visible = this.minusMark.visible = false;
    this.ring.visible = false;
  }

  setTheme(dark: boolean): void {
    this.dark = dark;
    this.tagPill.tint = dark ? SOLARIZED.base2 : SOLARIZED.base02;
    this.tagText.tint = dark ? SOLARIZED.base03 : SOLARIZED.base3;
    this.view.setTheme(dark);
    this.view2.setTheme(dark);
    const inv = dark ? SOLARIZED.base03 : SOLARIZED.base3;
    this.crabGlyph.tint = inv;
    this.plusMark.tint = inv;
    this.minusMark.tint = inv;
  }

  setViewport(x: number, y: number, w: number, h: number): void {
    this.vx = x;
    this.vy = y;
    this.vw = w;
    this.vh = h;
    this.homeX = x + w - HOME_INSET;
    this.homeY = y + h * HOME_HEIGHT;
    this.fitViews();
  }

  protected popBadge(x: number, y: number, text: string): void {
    this.badge.hidden = false;
    this.badge.textContent = text;
    this.badge.style.left = `${x}px`;
    this.badge.style.top = `${y}px`;
    replay(this.badge, "pop");
  }

  protected counterX(): number {
    const r = this.overlay.count.getBoundingClientRect();
    return r.left + r.width / 2;
  }

  protected counterY(): number {
    const r = this.overlay.count.getBoundingClientRect();
    return r.top + r.height / 2;
  }

  private writePips(spec: PuzzleSpec, left: number): void {
    const key = `${spec.id}|${left}`;
    if (key === this.pipsKey) return;
    this.pipsKey = key;
    const low = left > 0 && left <= 2 && spec.cuts > 3;
    const parts: string[] = [];
    for (let i = 0; i < spec.cuts; i++) {
      const cls = i < left ? (low ? "on low" : "on") : "off";
      parts.push(`<i class="${cls}"></i>`);
    }
    this.overlay.pips.innerHTML = parts.join("");
  }

  protected write(): void {
    const run = this.run;
    if (!run) return;
    const { spec, pos } = run;
    const state = `${run.phase}|${run.left}|${this.shown}|${pos.bank}|${pos.frozen ? 1 : 0}|${run.crab ? 1 : 0}|${this.sweeping ? 1 : 0}|${this.judged ? 1 : 0}`;
    if (state === this.written) return;
    this.written = state;
    const o = this.overlay;
    setText(o.cutsSub, `${run.left} of ${spec.cuts}`);
    this.writePips(spec, run.left);

    const addBank = spec.goal !== "shape" && (this.sweeping || slain(pos));
    const display = this.shown + (addBank ? pos.bank : 0);
    o.count.textContent = String(display);
    setClass(o.count, "frozen", pos.frozen && !this.judged);
    if (this.prevDisplay >= 0 && display !== this.prevDisplay) {
      this.countAnim = replayAnim(o.count, this.countAnim, display > this.prevDisplay ? TICK : FALL, display > this.prevDisplay ? 170 : 340);
    }
    this.prevDisplay = display;

    const showTotal = pos.bank > 0 && !addBank;
    o.total.textContent = addBank ? "final n" : pos.frozen && !this.judged ? "frozen" : showTotal ? `+${pos.bank} banked` : "regrowth";
    setClass(o.total, "strong", showTotal || (pos.frozen && !this.judged));
    if (showTotal && pos.bank !== this.prevBank) this.totalAnim = replayAnim(o.total, this.totalAnim, TICK, 180);
    this.prevBank = pos.bank;

    const showTurn = !this.judged && run.phase === "play" && run.seat !== null;
    setShown(o.turn, showTurn);
    if (showTurn) {
      setText(o.turn, run.crab ? "Crab" : "Your cut");
      setClass(o.turn, "foe", run.crab);
    }

    const won = this.judged && run.phase === "won";
    const lost = this.judged && run.phase === "lost";
    const reason = spec.goal !== "shape" && slain(pos) ? MISSED : run.left === 0 ? SPENT : OVERGROWN;
    setShown(o.verdict, this.judged);
    o.verdict.textContent = !this.judged ? "" : won ? SOLVED : reason;
    setClass(o.verdict, "won", won);
    setClass(o.verdict, "lost", lost);
    setClass(o.count, "won", won);
  }

  /** Draws paired portal rings, glows, and an animated directional conduit between live endpoints. */
  protected placePortals(time: number): void {
    this.portalArc.clear();
    const pIn = this.portalScreen(this.portalIn);
    const pOut = this.portalScreen(this.portalOut);
    const live = pIn !== null && pOut !== null;
    this.portalInRing.visible = this.portalInGlow.visible = live;
    this.portalOutRing.visible = this.portalOutGlow.visible = live;
    if (!live) return;

    const pulse = 1 + 0.06 * Math.sin(time * 4.2);
    const inR = (pIn.r + 7) * pulse;
    const outR = (pOut.r + 7) * (1 + 0.06 * Math.sin(time * 4.2 + Math.PI));
    this.portalInRing.position.set(pIn.x, pIn.y);
    this.portalInRing.scale.set(inR / RING_RADIUS);
    this.portalInGlow.position.set(pIn.x, pIn.y);
    this.portalInGlow.scale.set((inR * 2.8) / GLOW_SIZE);
    this.portalInGlow.alpha = this.dark ? 0.34 : 0.24;

    this.portalOutRing.position.set(pOut.x, pOut.y);
    this.portalOutRing.scale.set(outR / RING_RADIUS);
    this.portalOutGlow.position.set(pOut.x, pOut.y);
    this.portalOutGlow.scale.set((outR * 2.8) / GLOW_SIZE);
    this.portalOutGlow.alpha = this.dark ? 0.34 : 0.24;

    const dx = pOut.x - pIn.x;
    const dy = pOut.y - pIn.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 4) return;
    const lift = Math.min(92, Math.max(30, dist * 0.28));
    const cx = (pIn.x + pOut.x) * 0.5;
    const cy = Math.min(pIn.y, pOut.y) - lift;

    const g = this.portalArc;
    g.moveTo(pIn.x, pIn.y);
    g.quadraticCurveTo(cx, cy, pOut.x, pOut.y);
    g.stroke({ color: SOLARIZED.blue, alpha: this.dark ? 0.45 : 0.32, width: 2.2 });

    const bez = (t: number): [number, number] => {
      const u = 1 - t;
      return [u * u * pIn.x + 2 * u * t * cx + t * t * pOut.x, u * u * pIn.y + 2 * u * t * cy + t * t * pOut.y];
    };
    const [ax, ay] = bez(0.54);
    const tx = 2 * (1 - 0.54) * (cx - pIn.x) + 2 * 0.54 * (pOut.x - cx);
    const ty = 2 * (1 - 0.54) * (cy - pIn.y) + 2 * 0.54 * (pOut.y - cy);
    const ang = Math.atan2(ty, tx);
    const hs = 7;
    g.moveTo(ax - Math.cos(ang - 0.55) * hs, ay - Math.sin(ang - 0.55) * hs);
    g.lineTo(ax, ay);
    g.lineTo(ax - Math.cos(ang + 0.55) * hs, ay - Math.sin(ang + 0.55) * hs);
    g.stroke({ color: ROLE.currency, alpha: 0.85, width: 2.2 });

    if (!reducedMotion()) {
      for (let i = 0; i < 3; i++) {
        const t = (time * 0.48 + i / 3) % 1;
        const [bx, by] = bez(t);
        const alpha = Math.sin(t * Math.PI) * 0.85;
        g.circle(bx, by, 3.1).fill({ color: t < 0.5 ? SOLARIZED.blue : ROLE.currency, alpha });
      }
    }
  }

  /** Centers `+` and `−` polarity marks on dual hydra bodies. */
  protected placePolarity(): void {
    const dual = this.run?.pos.hydra2 !== null && this.run?.pos.hydra2 !== undefined;
    this.plusMark.visible = this.minusMark.visible = dual;
    if (!dual) return;
    this.plusMark.position.set(this.view.screenX(0), this.view.screenY(0));
    this.plusMark.scale.set((VIEW.bodyRadius * this.view.scale * 0.92) / EMBLEM_SIZE);
    this.minusMark.position.set(this.view2.screenX(0), this.view2.screenY(0));
    this.minusMark.scale.set((VIEW.bodyRadius * this.view2.scale * 0.92) / EMBLEM_SIZE);
  }

  /** Writes what cutting the aimed node does: ×n regrown copies, ±1 on n for a falling head, or a lowered label. */
  protected label(id: number, side: Side): void {
    const run = this.run!;
    const p = run.pos;
    const key = `${id}|${side}|${run.weapon}|${p.n}|${p.frozen ? 1 : 0}`;
    if (key === this.tagKey) return;
    this.tagKey = key;
    const fold = id === FOLD || id === FOLD2;
    const move = fold ? null : aim(run, id);
    const falls = fold || (move !== null && (move.weapon === "brand" || move.chain!.length === 2));
    const minus = falls && (fold ? id === FOLD2 : side === 1);
    let text = `×${p.n}`;
    if (move?.weapon === "drain") text = "label −1";
    else if (minus) text = p.frozen || p.n === 0 ? "±0" : "−1";
    else if (falls) text = p.frozen ? "+1 banked" : "+1";
    this.tagText.text = text;
    this.tagPill.width = (this.tagText.width + TAG_PAD * 2) / TAG_SCALE;
    this.tagText.position.set(TAG_PAD, 0);
  }
}
