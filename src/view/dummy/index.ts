import { sound } from "../../audio/sound";
import { DUMMY_COUNTER_MAX, DUMMY_DRAWN, DUMMY_FIRST, DUMMY_HISTORY, DUMMY_LOOK as LOOK, DUMMY_START, SAVE_KEY } from "../../config";
import { type DummyAction, type DummyInfo, type DummyKit, FIRST_CEILING, type Hit, LAW_OPTIONS, actionsAt, copiesOf, dummyTerm, fits, grow, kitOf, prune, relabel, sizeOf, strike } from "../../game/dummy";
import type { State } from "../../game/state";
import { cmp } from "../../math/buchholz";
import { type Hy, MARK, chainTo, parse, spec } from "../../math/cut";
import type { HydraAtlas, Textures } from "../textures";
import { AIM, COPY, QUIET, VANISH } from "./draw";
import { DummyHover } from "./hover";

export { arcZone, pickTurn, turnAt } from "./hover";

const STORE_KEY = `${SAVE_KEY}-dummy`;
const LAW_TWO = 2;
const FIRST_KIT: DummyKit = { ...DUMMY_START, ceiling: FIRST_CEILING, laws: LAW_OPTIONS.map((_, i) => i <= LAW_TWO) };

interface Snap {
  hydra: Hy;
  n: number;
}

interface Step extends Snap {
  focus: number;
  kept: number[];
}

/** Training hydra on stage, built and cut through per-node hover actions. */
export class DummyShow extends DummyHover {
  open = false;
  readonly info: DummyInfo;
  private onStage = false;
  private hydra: Hy;
  private n = 0;
  private focus = -1;
  private start: Snap;
  private readonly history: Step[] = [];
  private kit = FIRST_KIT;
  private checked = false;
  private version = 0;
  private hoverId = -1;
  private hoverAction: DummyAction | null = null;
  private hoverVersion = -1;
  private menuCapId = -1;
  private menuCapVersion = -1;
  private cursor = "";
  private away = false;
  private awayX = Number.NaN;
  private awayY = Number.NaN;
  private copiesPlayed = 0;
  private termFor: Hy | null = null;
  private readonly foot = { x: 0, y: 0, left: 0, room: 0 };

  constructor(
    tex: Textures,
    atlas: HydraAtlas,
    private readonly canvas: HTMLCanvasElement,
  ) {
    super(tex, atlas);
    const saved = restore();
    this.start = saved ?? { hydra: parse(DUMMY_FIRST), n: 1 };
    this.hydra = this.start.hydra;
    this.n = this.start.n;
    this.info = { law: saved?.law ?? LAW_TWO, n: this.n, size: sizeOf(this.hydra), undo: false, kit: this.kit, term: dummyTerm(this.hydra), next: this.nextTerm, level: 0 };
    this.termFor = this.hydra;
  }

  get shown(): boolean {
    return this.onStage;
  }

  setShown(on: boolean): void {
    if (on === this.onStage) return;
    this.onStage = on;
    this.layer.visible = on;
    if (on && !this.placed) this.load(this.hydra, null, -1, this.focus);
    if (!on) this.closeMenu();
  }

  /** Sets or clears the action previewed from the arc. */
  aimMenu(action: DummyAction | null): void {
    if (this.menuAction === action) return;
    this.menuAction = action;
    if (action === null || this.menuId < 0) return;
    const i = this.indexOf.get(this.menuId);
    if (i === undefined || this.buf.stub[i]) return;
    this.applyPreview(i, action);
    this.syncMenu(i, action);
  }

  /** Applies an action chosen from the open arc. */
  actMenu(action: DummyAction): void {
    if (this.menuId < 0) return;
    const i = this.indexOf.get(this.menuId);
    if (i === undefined || this.buf.stub[i]) return;
    this.perform(i, action, true);
  }

  /** Closes the menu and ignores the pointer until it moves. */
  leave(): void {
    this.away = true;
    this.awayX = this.awayY = Number.NaN;
    this.closeMenu();
  }

  /** Reads save unlocks and drops a stored build that no longer fits. */
  sync(s: State): void {
    const kit = kitOf(s);
    const info = this.info;
    const changed = !sameKit(kit, this.kit);
    if (changed) {
      this.kit = info.kit = kit;
      this.version++;
    }
    if (!this.kit.laws[info.law]) info.law = LAW_TWO;
    if ((changed || !this.checked) && !fits(this.start.hydra, this.kit)) {
      this.start = { hydra: parse(DUMMY_FIRST), n: 1 };
      this.hydra = this.start.hydra;
      this.n = this.start.n;
      this.history.length = 0;
      this.closeMenu();
      if (this.placed) this.load(this.hydra, null, -1, this.focus);
    }
    this.checked = true;
    this.refresh();
  }

  setLaw(i: number): void {
    if (!this.kit.laws[i]) return;
    this.info.law = i;
    this.version++;
    this.store();
  }

  /** Dials the counter by delta and stores it as the Reset target. */
  step(delta: number): void {
    const n = Math.max(0, Math.min(DUMMY_COUNTER_MAX, this.n + delta));
    if (n === this.n) return;
    this.n = n;
    this.start = { hydra: this.start.hydra, n };
    this.version++;
    this.refresh();
    this.store();
  }

  undo(): void {
    const last = this.history.pop();
    if (!last) return;
    this.closeMenu();
    this.hydra = last.hydra;
    this.n = last.n;
    this.focus = last.focus;
    this.fold.restore(last.kept);
    this.load(this.hydra, null, -1, this.focus);
    this.changed();
    sound.play("restore");
  }

  reset(): void {
    if (this.hydra === this.start.hydra && this.n === this.start.n) return;
    this.closeMenu();
    this.commit(this.start.hydra, this.start.n, null, -1, false, this.focus);
    sound.play("restore");
  }

  /** Applies a direct click on a head, body, stub, or knot. */
  click(x: number, y: number): void {
    const i = this.target(x, y);
    if (i < 0) return this.closeMenu();
    if (this.ids[i] === this.menuId && !this.onArcNode(x, y, i)) return;
    const id = this.ids[i];
    const sx = this.sx(i);
    if (this.buf.stub[i]) {
      this.closeMenu();
      this.focus = id;
      this.load(this.hydra, null, -1, id);
      this.version++;
      return sound.play("grow", sx);
    }
    if (i === 0) return this.perform(0, "grow", false);
    if (this.buf.kids[i] === 0) return this.perform(i, "cut", false);
    this.pinned = this.clock < this.settle;
    this.menuId = id;
    this.menuAction = null;
    this.openX = x;
    this.openY = y;
    this.applyPreview(i, null);
    this.syncMenu(i, null);
  }

  update(dt: number, px: number, py: number): void {
    if (!this.onStage) return;
    this.advance(dt);
    while (this.copiesPlayed < this.copies && this.clock >= this.copyAt[this.copiesPlayed]) sound.play("grow", NaN, Math.min(6, this.copiesPlayed++));
    if (this.away && Number.isNaN(this.awayX)) {
      this.awayX = px;
      this.awayY = py;
    } else if (px !== this.awayX || py !== this.awayY) this.away = false;
    if (!this.away) this.hover(px, py);
    this.stepGhost(dt);
    this.info.level = this.ghostLevel;
    this.info.next = this.nextTerm;
    this.draw();
  }

  /** Returns the screen point under the dummy's foot and the stage bounds, or null. */
  spot(): { x: number; y: number; left: number; room: number } | null {
    if (!this.onStage || !this.placed) return null;
    const at = this.foot;
    at.x = this.camX.value;
    at.y = this.camY.value + (LOOK.post + LOOK.postWidth) * this.camS.value + LOOK.footGap;
    at.left = this.vx;
    at.room = this.vw;
    return at;
  }

  private perform(i: number, action: DummyAction, fromMenu: boolean): void {
    this.forgetOpening();
    const id = this.ids[i];
    const sx = this.sx(i);
    if (action === "grow" || action === "prune" || action === "label") {
      const next = action === "grow" ? grow(this.hydra, id, this.kit) : action === "prune" ? prune(this.hydra, id) : relabel(this.hydra, id, this.kit);
      if (!next) return sound.play("miss", sx);
      this.commit(next, this.n, null, -1, true, this.focusAfter(id, action, null));
      sound.play(action === "grow" ? "grow" : action === "prune" ? "fall" : "drip", sx);
      if (action === "prune" || !fromMenu) return this.closeMenu();
      const at = this.indexOf.get(id);
      if (at === undefined || this.buf.stub[at]) return this.closeMenu();
      this.pinned = true;
      this.menuId = id;
      this.menuAction = action;
      this.applyPreview(at, action);
      this.syncMenu(at, action);
      return;
    }
    const hit = this.aim(i);
    if (!hit || this.refused) return sound.play("miss", sx);
    const depth = this.buf.depth[i];
    const fall = hit.cut === null || hit.cut.rule !== MARK ? id : -1;
    this.commit(hit.hydra, hit.n, hit.cut, fall, false, this.focusAfter(id, "cut", hit));
    this.closeMenu();
    if (hit.cut?.rule === MARK) sound.play("drip", sx);
    else sound.play(hit.cut ? "cut" : "fall", sx, hit.cut ? Math.min(6, Math.max(0, depth - 1)) : 0);
  }

  private focusAfter(id: number, action: DummyAction, hit: Hit | null): number {
    if (hit?.cut) return hit.cut.anchor;
    if (hit || action === "prune") {
      const chain = chainTo(this.hydra, id);
      return chain && chain.length >= 2 ? chain[chain.length - 2]!.id : this.hydra.id;
    }
    return id;
  }

  private commit(hydra: Hy, n: number, cut: Hit["cut"], fall: number, build: boolean, focus: number): void {
    this.history.push({ hydra: this.hydra, n: this.n, focus: this.focus, kept: this.fold.keptIds() });
    if (this.history.length > DUMMY_HISTORY) this.history.shift();
    this.hydra = hydra;
    this.n = n;
    this.focus = focus;
    if (build) this.start = { hydra, n };
    this.load(hydra, cut, fall, focus);
    this.copiesPlayed = 0;
    this.changed();
    if (build) this.store();
  }

  private changed(): void {
    this.version++;
    this.refresh();
  }

  private refresh(): void {
    const info = this.info;
    if (this.termFor !== this.hydra) {
      this.termFor = this.hydra;
      info.term = dummyTerm(this.hydra);
    }
    info.n = this.n;
    info.size = sizeOf(this.hydra);
    info.undo = this.history.length > 0;
  }

  private defaultAction(i: number): DummyAction | null {
    return i === 0 ? "grow" : this.buf.kids[i] === 0 ? "cut" : null;
  }

  private aim(i: number): Hit | null {
    const hit = strike(this.hydra, this.n, this.ids[i], LAW_OPTIONS[this.info.law]!.law);
    this.refused = hit === null || sizeOf(hit.hydra) > DUMMY_DRAWN;
    return hit;
  }

  private hover(px: number, py: number): void {
    if (px !== this.openX || py !== this.openY) this.openX = this.openY = Number.NaN;
    if (this.clock < this.settle) {
      if (!this.pinned || this.menuId < 0) return this.closeMenu();
      const m = this.indexOf.get(this.menuId);
      if (m === undefined || this.drawn[m] <= 0 || this.buf.stub[m]) return this.closeMenu();
      if (this.zoneOf(px, py) === 0 && !this.holds(px, py, m)) return this.closeMenu();
      const action = this.menuAction ?? (this.onArcNode(px, py, m) ? this.defaultAction(m) : null);
      this.applyPreview(m, action);
      this.syncMenu(m, action);
      return;
    }
    const i = this.target(px, py);
    if (i < 0) return this.closeMenu();
    if (this.buf.stub[i]) {
      this.hideMenu();
      if (this.ids[i] === this.hoverId && this.version === this.hoverVersion && this.hoverAction === null) return;
      this.clearPreview();
      this.hoverId = this.ids[i];
      this.hoverVersion = this.version;
      this.aimAt = i;
      return this.setCursor("pointer");
    }
    const id = this.ids[i];
    if (id !== this.menuId) {
      this.pinned = false;
      this.menuId = id;
      this.menuAction = null;
      this.openX = px;
      this.openY = py;
    } else if (this.pinned && this.zoneOf(px, py) !== 2) {
      this.pinned = false;
      if (!this.holds(px, py, i)) {
        this.closeMenu();
        return this.hover(px, py);
      }
      this.dropArc();
    }
    const action = this.menuAction ?? (this.onArcNode(px, py, i) ? this.defaultAction(i) : null);
    this.applyPreview(i, action);
    this.syncMenu(i, action);
  }

  private syncMenu(i: number, action: DummyAction | null): void {
    const id = this.ids[i];
    if (id !== this.menuCapId || this.version !== this.menuCapVersion) {
      this.menuCapId = id;
      this.menuCapVersion = this.version;
      actionsAt(this.menu, this.hydra, id, this.kit);
      this.tagged = this.menu.hasCut && (this.buf.depth[i] >= 2 || LAW_OPTIONS[this.info.law]!.law.kind === "lin");
    }
    this.publishMenu(i, this.version, action);
  }

  private applyPreview(i: number, action: DummyAction | null): void {
    const id = this.ids[i];
    if (id === this.hoverId && action === this.hoverAction && this.version === this.hoverVersion) return;
    this.hoverId = id;
    this.hoverAction = action;
    this.hoverVersion = this.version;
    this.mark.fill(QUIET);
    this.aimAt = i;
    this.anchorAt = this.ghostAt = this.labelAt = -1;
    this.refused = false;
    this.setTag("");
    this.preview(null, null);
    if (action === "grow") {
      const next = grow(this.hydra, id, this.kit);
      this.refused = next === null;
      this.ghostAt = i;
      this.preview(next, null, id);
    } else if (action === "prune") {
      this.markBranch(i, VANISH);
      this.preview(prune(this.hydra, id), null, this.focusAfter(id, "prune", null));
    } else if (action === "label") {
      const next = relabel(this.hydra, id, this.kit);
      this.refused = next === null;
      if (next) {
        const at = chainTo(next, id)!;
        this.labelAt = i;
        this.labelNext = at[at.length - 1]!.label;
      }
      this.preview(next, null, id);
    } else if (action === "cut") this.markHit(i);
    this.setCursor(action === null ? "" : this.refused ? "not-allowed" : "pointer");
  }

  private clearPreview(): void {
    if (this.hoverId < 0 && this.aimAt < 0 && this.cursor === "") return;
    this.hoverId = -1;
    this.hoverAction = null;
    this.hoverVersion = -1;
    this.mark.fill(QUIET);
    this.aimAt = this.anchorAt = this.ghostAt = this.labelAt = -1;
    this.refused = false;
    this.setTag("");
    this.preview(null, null);
    this.setCursor("");
  }

  private closeMenu(): void {
    this.hideMenu();
    this.clearPreview();
  }

  private markHit(i: number): void {
    const hit = this.aim(i);
    const counter = LAW_OPTIONS[this.info.law]!.law.kind === "lin";
    if (!hit) return;
    if (!this.refused) this.preview(hit.hydra, hit, this.focusAfter(this.ids[i], "cut", hit));
    const c = hit.cut;
    this.mark[i] = AIM;
    if (!c) return this.setTag(counter ? "+1" : "");
    const copies = copiesOf(LAW_OPTIONS[this.info.law]!.law, this.n, this.hydra);
    const shade = copies === 0 && c.rule !== MARK ? VANISH : COPY;
    for (const s of c.sources) {
      const k = this.repOf.get(s);
      if (k !== undefined && k !== i) this.mark[k] = shade;
    }
    this.anchorAt = this.repOf.get(c.anchor) ?? -1;
    this.setTag(`×${copies}`);
  }

  private setCursor(cursor: string): void {
    if (cursor !== this.cursor) this.canvas.style.cursor = this.cursor = cursor;
  }

  private store(): void {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({ build: spec(this.start.hydra), n: this.start.n, law: LAW_OPTIONS[this.info.law]!.label }));
    } catch {
      return;
    }
  }
}

function restore(): (Snap & { law: number }) | null {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(STORE_KEY) : null;
    if (!raw) return null;
    const data = JSON.parse(raw) as { build?: unknown; n?: unknown; law?: unknown };
    if (typeof data.build !== "string") return null;
    const n = typeof data.n === "number" && Number.isInteger(data.n) ? Math.max(0, Math.min(DUMMY_COUNTER_MAX, data.n)) : 1;
    const law = LAW_OPTIONS.findIndex((l) => l.label === data.law);
    return { hydra: parse(data.build), n, law: law >= 0 ? law : LAW_TWO };
  } catch {
    return null;
  }
}

function sameKit(a: DummyKit, b: DummyKit): boolean {
  return a.nodes === b.nodes && a.depth === b.depth && a.label === b.label && cmp(a.ceiling, b.ceiling) === 0 && a.laws.every((on, i) => on === b.laws[i]);
}
