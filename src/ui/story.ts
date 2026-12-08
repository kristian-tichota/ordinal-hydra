import { STORY, STORY_LOOK, type StoryEntry } from "../config/story";
import type { State } from "../game/state";
import { StoryWatch, opening } from "../game/story";
import { type StoryStage, regrowthOf } from "../view/story";
import { button, h, setClass, setHtml, setShown } from "./dom";
import { debugShown } from "./pages/debug";

const IDLE = 0;
const CLICK = 1;
const CUT = 2;
const HOLD = 3;
const CUTS = 4;
const CLOSING = 5;
const BATTLE = 6;
const CLOSE_S = 0.6;
const ON = "story-on";

/** Plays a story entry full screen: paragraphs, directives, and waits for the reader. */
export class StoryPlayer {
  readonly root = h("div", "story");
  private readonly text = h("p", "story-text");
  private readonly info = h("p", "story-info");
  private readonly picture = h("div", "duel story-battle story-picture");
  private readonly pictureCount = h("div", "count");
  private readonly more = h("span", "story-more");
  private entry: StoryEntry | null = null;
  private at = 0;
  private wait = IDLE;
  private timer = 0;
  private cutsLeft = 0;
  /** Whether the running cuts, or the reader's awaited cut, take marked heads. */
  private marking = false;
  private gap = 0;
  /** Whether the reader has acted since the shown paragraph appeared. */
  private answered = true;
  private ordinal = false;
  private counter = false;
  private count = false;
  private aiming = false;
  /** Whether a battle ran at the last refresh. */
  private fought = false;

  constructor(
    private readonly stage: StoryStage,
    battle: HTMLElement,
    private readonly done: (e: StoryEntry) => void,
  ) {
    const skip = button("Skip", () => this.finish(), "story-skip", "Skip (Esc)");
    this.root.hidden = true;
    battle.classList.add("story-battle");
    this.picture.append(this.pictureCount);
    this.root.append(skip, battle, this.picture, this.info, this.text, this.more);
    this.root.addEventListener("pointermove", () => this.stage.wake());
    this.root.addEventListener("pointerdown", (e) => {
      this.stage.wake();
      if (e.target === skip) return;
      if (this.wait === CUT && this.stage.cutAt(e.clientX, e.clientY, this.marking)) this.resume();
      else if (this.wait === CLICK) this.resume();
    });
    window.addEventListener(
      "keydown",
      (e) => {
        if (!this.entry || e.ctrlKey || e.metaKey || e.altKey) return;
        e.preventDefault();
        e.stopPropagation();
        this.stage.wake();
        if (e.repeat) return;
        if (e.key === "Escape") this.finish();
        else if ((e.code === "Space" || e.code === "Enter") && this.wait === CLICK) this.resume();
      },
      { capture: true },
    );
  }

  get active(): boolean {
    return this.entry !== null;
  }

  play(entry: StoryEntry): void {
    if (this.entry) return;
    this.entry = entry;
    this.at = 0;
    this.wait = IDLE;
    this.answered = true;
    this.ordinal = this.counter = this.count = false;
    this.stage.clear();
    this.stage.wake();
    this.stage.setCounter(0);
    this.stage.law = regrowthOf("n");
    this.stage.layer.visible = true;
    setHtml(this.text, "");
    setClass(this.text, "shown", false);
    setClass(this.root, "closing", false);
    this.refresh();
    this.root.hidden = false;
    document.body.classList.add(ON);
    this.advance();
  }

  update(dt: number, pointerX: number, pointerY: number): void {
    if (!this.entry) return;
    this.stage.update(dt, pointerX, pointerY);
    if (this.stage.battling !== this.fought) this.refresh();
    const aiming = this.wait === CUT && this.stage.aimAt(pointerX, pointerY, this.marking) >= 0;
    if (aiming !== this.aiming) setClass(this.root, "aim", (this.aiming = aiming));
    if (this.wait === HOLD || this.wait === CLOSING) {
      this.timer -= dt;
      if (this.timer > 0) return;
      if (this.wait === CLOSING) return this.close();
      this.wait = IDLE;
      this.advance();
    } else if (this.wait === BATTLE) {
      if (!this.stage.stopped) return;
      this.wait = IDLE;
      this.advance();
    } else if (this.wait === CUTS) {
      if (this.stage.battling) return;
      this.timer -= dt;
      if (this.timer > 0) return;
      for (; this.timer <= 0 && this.cutsLeft > 0; this.cutsLeft--) {
        if (!(this.marking ? this.stage.cutMark() : this.stage.cutNext())) this.cutsLeft = 1;
        this.gap = Math.max(STORY_LOOK.cutMin, this.gap * STORY_LOOK.cutRatio);
        this.timer += this.gap;
      }
      this.refresh();
      if (this.cutsLeft > 0) return;
      this.wait = IDLE;
      this.advance();
    }
  }

  /** Ends the entry at once, records it, and fades back to the game. */
  finish(): void {
    const e = this.entry;
    if (!e || this.wait === CLOSING) return;
    this.wait = CLOSING;
    this.timer = CLOSE_S;
    setClass(this.root, "closing", true);
    setShown(this.more, false);
    document.body.classList.remove(ON);
    this.done(e);
  }

  private close(): void {
    this.entry = null;
    this.wait = IDLE;
    this.root.hidden = true;
    this.stage.layer.visible = false;
    this.stage.clear();
  }

  private resume(): void {
    this.answered = true;
    this.wait = IDLE;
    this.refresh();
    this.advance();
  }

  /** Runs beats until one waits; breaks and the end wait for the reader after text. */
  private advance(): void {
    const beats = this.entry!.beats;
    while (this.wait === IDLE) {
      const b = beats[this.at];
      if (!b) {
        if (this.answered) return this.finish();
        this.wait = CLICK;
        break;
      }
      this.at++;
      switch (b.kind) {
        case "break":
          if (!this.answered) this.wait = CLICK;
          break;
        case "say":
          setClass(this.text, "shown", false);
          // Workaround: a forced reflow restarts the fade for the new paragraph.
          void this.text.offsetWidth;
          setHtml(this.text, b.html);
          setClass(this.text, "shown", true);
          this.answered = false;
          break;
        case "hydra":
          this.stage.show(b.spec);
          break;
        case "law":
          this.stage.law = regrowthOf(b.law);
          break;
        case "counter":
          this.counter = b.n !== null;
          if (b.n !== null) this.stage.setCounter(b.n);
          break;
        case "ordinal":
          this.ordinal = b.on;
          break;
        case "count":
          this.count = b.on;
          break;
        case "cut":
          this.cutsLeft = b.times;
          this.marking = b.mark;
          this.gap = this.timer = STORY_LOOK.cutFirst;
          this.wait = CUTS;
          break;
        case "wait":
          if (b.until === "battle") {
            this.stage.stopAt(b.mark);
            if (this.stage.striking) this.wait = BATTLE;
            break;
          }
          this.marking = b.mark;
          this.wait = b.until === "cut" ? (this.stage.alive ? CUT : IDLE) : CLICK;
          if (this.wait === IDLE) this.answered = true;
          break;
        case "hold":
          this.timer = b.seconds;
          this.wait = HOLD;
          break;
        case "zoom":
          if ("tip" in b) this.stage.zoomTip(b.seconds);
          else this.stage.zoomTo(b.factor, b.seconds);
          break;
        case "battle":
          this.stage.battle(b.seconds);
          break;
        case "fall":
          this.stage.fall();
          break;
      }
    }
    this.refresh();
  }

  private refresh(): void {
    this.fought = this.stage.battling;
    const parts: string[] = [];
    const shown = this.stage.shown && !this.stage.battling;
    if (shown && this.ordinal) parts.push(this.stage.ordinalHtml());
    const count = this.count ? this.stage.countHtml() : "";
    const picture = shown && this.counter ? this.stage.pictureHtml : "";
    if (shown && this.counter && !picture) parts.push(`n ${this.stage.counterHtml()}${count ? ` → ${count}` : ""}`);
    setHtml(this.info, parts.join(" · "));
    setHtml(this.pictureCount, picture);
    setShown(this.picture, picture !== "");
    this.stage.reserve(picture ? this.picture.getBoundingClientRect().bottom + STORY_LOOK.reserveGap : 0);
    setShown(this.more, this.wait === CLICK);
    this.stage.paused = this.wait === CLICK;
  }
}

/** Plays due interludes and the opening of a save that has not begun. */
export function storyDirector(player: StoryPlayer, blocked: () => boolean, toast: (text: string) => void): { update(s: State, now: number): void } {
  const watch = new StoryWatch(STORY);
  let checked: State | null = null;
  let since = 0;
  return {
    update: (s, now) => {
      const debug = debugShown();
      watch.step(s, debug, (e) => toast(`Journal · ${e.title}`));
      if (player.active) return;
      if (checked !== s) {
        checked = s;
        const first = opening(s, STORY, debug);
        if (first) return player.play(first);
      }
      const id = s.story.due[0];
      if (id === undefined || blocked()) {
        since = 0;
        return;
      }
      since ||= now;
      if (now - since < STORY_LOOK.delay * 1000) return;
      since = 0;
      const entry = STORY.find((e) => e.id === id);
      if (entry && (debug || !entry.draft)) player.play(entry);
      else s.story.due.shift();
    },
  };
}
