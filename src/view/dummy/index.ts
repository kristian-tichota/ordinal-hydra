import { sound } from "../../audio/sound";
import { DUMMY_COUNTER_MAX, DUMMY_DRAWN, DUMMY_FIRST, DUMMY_HISTORY, DUMMY_LOOK as LOOK, DUMMY_START, SAVE_KEY } from "../../config";
import { type DummyInfo, type DummyKit, type DummyTool, FIRST_CEILING, type Hit, LAW_OPTIONS, copiesOf, dummyTerm, fits, grow, kitOf, prune, relabel, sizeOf, strike, toolOpen } from "../../game/dummy";
import { cmp } from "../../math/buchholz";
import type { State } from "../../game/state";
import { type Hy, MARK, chainTo, parse, spec } from "../../math/cut";
import type { HydraAtlas, Textures } from "../textures";
import { AIM, COPY, QUIET, VANISH } from "./draw";
import { DummyGhost } from "./ghost";

const STORE_KEY = `${SAVE_KEY}-dummy`;
const MIN_REACH = 18;
const REACH = 1.6;
const STEADY_TWO = 2;
const FOOT_GAP = 10;
const BUILD: ReadonlySet<DummyTool> = new Set(["grow", "prune", "label"]);
const FIRST_KIT: DummyKit = { ...DUMMY_START, ceiling: FIRST_CEILING, laws: LAW_OPTIONS.map((_, i) => i <= STEADY_TWO), brand: false, drain: false };

interface Snap {
  hydra: Hy;
  n: number;
}

interface Step extends Snap {
  focus: number;
  kept: number[];
}

/** The training hydra on stage: built and cut by hand, its regrowth unrolling from the originals. */
export class DummyShow extends DummyGhost {
  /** Whether the Dummy tab asks for the stage. */
  open = false;
  readonly info: DummyInfo;
  private onStage = false;
  private hydra: Hy;
  private n = 0;
  /** Id of the node the picture stays open around: where the last change landed or the last opened stub. */
  private focus = -1;
  private start: Snap;
  private readonly history: Step[] = [];
  private kit = FIRST_KIT;
  private checked = false;
  private version = 0;
  private hoverId = -1;
  private hoverVersion = -1;
  private cursor = "";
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
    this.info = { tool: "club", law: saved?.law ?? STEADY_TWO, n: this.n, size: sizeOf(this.hydra), undo: false, kit: this.kit, term: dummyTerm(this.hydra), next: this.nextTerm, level: 0 };
    this.termFor = this.hydra;
  }

  get shown(): boolean {
    return this.onStage;
  }

  /** Shows or hides the dummy on stage. */
  setShown(on: boolean): void {
    if (on === this.onStage) return;
    this.onStage = on;
    this.layer.visible = on;
    if (on && !this.placed) this.load(this.hydra, null, -1, this.focus);
    if (!on && this.cursor !== "") this.canvas.style.cursor = this.cursor = "";
  }

  /** Reads what the save has encountered; drops a stored build that no longer fits. */
  sync(s: State): void {
    const kit = kitOf(s);
    const info = this.info;
    const changed = !sameKit(kit, this.kit);
    if (changed) {
      this.kit = info.kit = kit;
      this.version++;
    }
    if (!toolOpen(this.kit, info.tool)) info.tool = "club";
    if (!this.kit.laws[info.law]) info.law = STEADY_TWO;
    if ((changed || !this.checked) && !fits(this.start.hydra, this.kit)) {
      this.start = { hydra: parse(DUMMY_FIRST), n: 1 };
      this.hydra = this.start.hydra;
      this.n = this.start.n;
      this.history.length = 0;
      if (this.placed) this.load(this.hydra, null, -1, this.focus);
    }
    this.checked = true;
    this.refresh();
  }

  setTool(tool: DummyTool): void {
    if (!toolOpen(this.kit, tool)) return;
    this.info.tool = tool;
    this.version++;
  }

  setLaw(i: number): void {
    if (!this.kit.laws[i]) return;
    this.info.law = i;
    this.version++;
    this.store();
  }

  /** Dials the counter by delta; the dialled value is where Reset returns. */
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
    this.hydra = last.hydra;
    this.n = last.n;
    this.focus = last.focus;
    this.fold.restore(last.kept);
    this.load(this.hydra, null, -1, this.focus);
    this.changed();
    sound.play("restore");
  }

  /** Returns to the last build and its counter. */
  reset(): void {
    if (this.hydra === this.start.hydra && this.n === this.start.n) return;
    this.commit(this.start.hydra, this.start.n, null, -1, false, this.focus);
    sound.play("restore");
  }

  /** Applies the current tool at a screen point. */
  click(x: number, y: number): void {
    const i = this.pick(x, y);
    if (i < 0) return;
    const id = this.ids[i];
    const tool = this.info.tool;
    const sx = this.sx(i);
    if (this.buf.stub[i]) {
      this.focus = id;
      this.load(this.hydra, null, -1, id);
      this.version++;
      return sound.play("grow", sx);
    }
    if (BUILD.has(tool)) {
      const next = tool === "grow" ? grow(this.hydra, id, this.kit) : tool === "prune" ? prune(this.hydra, id) : relabel(this.hydra, id, this.kit);
      if (!next) return sound.play("miss", sx);
      this.commit(next, this.n, null, -1, true, this.focusAfter(id, null));
      return sound.play(tool === "grow" ? "grow" : tool === "prune" ? "fall" : "drip", sx);
    }
    const hit = this.aim(i);
    if (!hit || this.refused) return sound.play("miss", sx);
    const fall = hit.cut === null || (hit.cut.rule !== MARK && tool !== "drain") ? id : -1;
    this.commit(hit.hydra, hit.n, hit.cut, fall, false, this.focusAfter(id, hit));
    if (tool === "drain" || hit.cut?.rule === MARK) sound.play("drip", sx);
    else if (tool === "brand") sound.play("sear", sx);
    else sound.play(hit.cut ? "cut" : "fall", sx, hit.cut ? Math.min(6, Math.max(0, this.buf.depth[i] - 1)) : 0);
  }

  update(dt: number, px: number, py: number): void {
    if (!this.onStage) return;
    this.advance(dt);
    while (this.copiesPlayed < this.copies && this.clock >= this.copyAt[this.copiesPlayed]) sound.play("grow", NaN, Math.min(6, this.copiesPlayed++));
    this.hover(px, py);
    this.stepGhost(dt);
    this.info.level = this.ghostLevel;
    this.info.next = this.nextTerm;
    this.draw();
  }

  /** Returns the screen point under the dummy's foot and the stage's left edge and width, or null while off stage. */
  spot(): { x: number; y: number; left: number; room: number } | null {
    if (!this.onStage || !this.placed) return null;
    const at = this.foot;
    at.x = this.camX.value;
    at.y = this.camY.value + (LOOK.post + LOOK.postWidth) * this.camS.value + FOOT_GAP;
    at.left = this.vx;
    at.room = this.vw;
    return at;
  }

  /** Returns the node a change at the node of id leaves in view: a cut's anchor, a pruned node's parent, else the node itself. */
  private focusAfter(id: number, hit: Hit | null): number {
    if (hit?.cut) return hit.cut.anchor;
    if (hit || this.info.tool === "prune") {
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

  /** Returns the node a click at a screen point would act on, or −1. */
  private pick(x: number, y: number): number {
    const { buf } = this;
    const tool = this.info.tool;
    const S = this.camS.value;
    let best = -1;
    let near = Infinity;
    for (let i = 0; i < buf.count; i++) {
      if (this.drawn[i] <= 0 || !this.target(i, tool)) continue;
      const d = Math.hypot(this.sx(i) - x, this.sy(i) - y);
      const reach = Math.max(MIN_REACH, (i === 0 ? this.reach(0) : this.rad[i] * S * REACH));
      if (d < reach && d < near) {
        near = d;
        best = i;
      }
    }
    return best;
  }

  /** Whether a tool acts on node i. */
  private target(i: number, tool: DummyTool): boolean {
    const { buf } = this;
    if (tool === "grow" || buf.stub[i]) return true;
    if (i === 0) return false;
    if (tool === "prune") return true;
    if (tool === "label") return buf.depth[i] >= 2;
    if (tool === "drain") return buf.kind[i] > 0;
    return buf.kids[i] === 0 && !buf.stub[i];
  }

  /** Returns the blow the current tool lands on node i, marking it refused when too large or void. */
  private aim(i: number): Hit | null {
    const hit = strike(this.hydra, this.n, this.ids[i], this.info.tool, LAW_OPTIONS[this.info.law]!.law);
    this.refused = hit === null || sizeOf(hit.hydra) > DUMMY_DRAWN;
    return hit;
  }

  /** Marks what the action under the pointer touches: the aim, copied or vanishing parts, and the anchor. */
  private hover(px: number, py: number): void {
    const i = this.clock < this.settle ? -1 : this.pick(px, py);
    const id = i < 0 ? -1 : this.ids[i];
    if (id === this.hoverId && this.version === this.hoverVersion) return;
    this.hoverId = id;
    this.hoverVersion = this.version;
    this.mark.fill(QUIET);
    this.aimAt = this.anchorAt = this.ghostAt = this.labelAt = -1;
    this.refused = false;
    this.setTag("");
    this.preview(null, null);
    if (i < 0) return this.setCursor("");
    this.aimAt = i;
    const tool = this.info.tool;
    if (this.buf.stub[i]) return this.setCursor("pointer");
    if (tool === "grow") {
      const next = grow(this.hydra, id, this.kit);
      this.refused = next === null;
      this.ghostAt = i;
      this.preview(next, null, id);
    } else if (tool === "prune") {
      this.markBranch(i, VANISH);
      this.preview(prune(this.hydra, id), null, this.focusAfter(id, null));
    } else if (tool === "label") {
      this.labelAt = i;
      this.labelNext = this.buf.kind[i] >= this.kit.label ? 0 : this.buf.kind[i] + 1;
      this.preview(relabel(this.hydra, id, this.kit), null, id);
    } else this.markHit(i);
    this.setCursor(this.refused ? "not-allowed" : "pointer");
  }

  private markHit(i: number): void {
    const hit = this.aim(i);
    const tool = this.info.tool;
    const counter = LAW_OPTIONS[this.info.law]!.law.kind === "lin";
    if (!hit) return;
    if (!this.refused) this.preview(hit.hydra, hit, this.focusAfter(this.ids[i], hit));
    const c = hit.cut;
    if (tool === "drain") {
      this.labelAt = i;
      this.labelNext = this.buf.kind[i] - 1;
      return this.setTag("label −1");
    }
    this.mark[i] = AIM;
    if (!c || tool === "brand") return this.setTag(counter ? "+1" : "");
    const copies = copiesOf(LAW_OPTIONS[this.info.law]!.law, this.n, this.hydra);
    const shade = copies === 0 && c.rule !== MARK ? VANISH : COPY;
    for (const s of c.sources) {
      const k = this.repOf.get(s);
      if (k !== undefined && k !== i) this.mark[k] = shade;
    }
    this.anchorAt = this.repOf.get(c.anchor) ?? -1;
    this.setTag(`×${copies}`);
  }

  /** Marks node i and everything above it. */
  private markBranch(i: number, shade: number): void {
    const { buf } = this;
    this.mark[i] = shade;
    for (let k = i + 1; k < buf.count && buf.depth[k] > buf.depth[i]; k++) this.mark[k] = shade;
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

/** Reads the stored build, counter, and law, or null. */
function restore(): (Snap & { law: number }) | null {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(STORE_KEY) : null;
    if (!raw) return null;
    const data = JSON.parse(raw) as { build?: unknown; n?: unknown; law?: unknown };
    if (typeof data.build !== "string") return null;
    const n = typeof data.n === "number" && Number.isInteger(data.n) ? Math.max(0, Math.min(DUMMY_COUNTER_MAX, data.n)) : 1;
    const law = LAW_OPTIONS.findIndex((l) => l.label === data.law);
    return { hydra: parse(data.build), n, law: law >= 0 ? law : STEADY_TWO };
  } catch {
    return null;
  }
}

function sameKit(a: DummyKit, b: DummyKit): boolean {
  return a.nodes === b.nodes && a.depth === b.depth && a.label === b.label && cmp(a.ceiling, b.ceiling) === 0 && a.brand === b.brand && a.drain === b.drain && a.laws.every((on, i) => on === b.laws[i]);
}
