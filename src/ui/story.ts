import "katex/dist/katex.min.css";
import { sound } from "../audio/sound";
import { type Aim, story, STORY_LOOK, type StoryEntry } from "../config/story";
import type { State } from "../game/state";
import { StoryWatch, opening, regrowthOf } from "../game/story";
import { reducedMotion } from "../view/anim";
import { smooth } from "../view/num";
import type { StoryStage } from "../view/story";
import { button, h, put, replay, setClass, setHtml, setShown, setText } from "./dom";
import { ICON } from "./format";
import { debugShown } from "./pages/debug";

const IDLE = 0;
const CLICK = 1;
const CUT = 2;
const HOLD = 3;
const CUTS = 4;
const CLOSING = 5;
const BATTLE = 6;
const SETTLE = 7;
const CLOSE_S = 0.6;
const ENTER_S = 0.6;
const ON = "story-on";
const GO_ON = "Click or press Enter to continue";
const REPEAT = "Click or press Enter to repeat";
const CUT_HINT: Record<Aim, string> = { any: "Click a head to cut it", mark: "Click the head with the hat to cut it" };
const STOP = /[.!?…]/;
const PAUSE = /[,;:—]/;
const TYPE_STEP_S = 0.055;
const MATH_STEP_S = 0.11;

/** Staggers each character's fade and each formula's sweep; returns the reveal's seconds. */
function typeOut(root: HTMLElement, marks: number[]): number {
  const L = STORY_LOOK;
  marks.length = 0;
  let t = 0;
  let owed = 0;
  let lastMark = -Infinity;
  const mark = (at: number, gap: number): void => {
    if (at - lastMark < gap) return;
    marks.push(at);
    lastMark = at;
  };
  const walk = (node: Node): void => {
    for (const kid of [...node.childNodes]) {
      if (kid instanceof HTMLElement && kid.classList.contains("tx-m")) {
        const shown = kid.classList.contains("tx-d");
        const d = Math.max(shown ? L.mathMin : L.typeFade, (kid.querySelector(".katex-html")?.textContent?.length ?? 0) / L.typeRate);
        t += owed;
        kid.style.animationDelay = `${t.toFixed(3)}s`;
        kid.style.animationDuration = `${d.toFixed(3)}s`;
        for (let m = t; m < t + d - 0.04; m += MATH_STEP_S) mark(m, TYPE_STEP_S);
        t += d;
        owed = shown ? L.sentenceStop : 0;
      } else if (kid.nodeType === Node.TEXT_NODE) {
        const chars = [...(kid.textContent ?? "")];
        const out = document.createDocumentFragment();
        chars.forEach((ch, i) => {
          if (ch.trim() === "") return out.append(ch);
          t += owed;
          const c = h("span", "tx-c", ch);
          c.style.animationDelay = `${t.toFixed(3)}s`;
          out.append(c);
          mark(t, TYPE_STEP_S);
          t += 1 / L.typeRate;
          const end = i + 1 >= chars.length || chars[i + 1]!.trim() === "";
          owed = !end ? 0 : STOP.test(ch) ? L.sentenceStop : PAUSE.test(ch) ? L.clauseStop : 0;
        });
        kid.replaceWith(out);
      } else walk(kid);
    }
  };
  root.style.setProperty("--fade", `${L.typeFade}s`);
  walk(root);
  return t + L.typeFade;
}

/** Plays a story entry full screen: paragraphs, directives, and waits for the reader. */
export class StoryPlayer {
  readonly root = h("div", "story");
  private readonly text = h("p", "story-text");
  private readonly info = h("div", "story-info");
  private readonly ordEl = h("span", "story-stat story-ord");
  private readonly counterEl = h("span", "story-stat story-counter");
  private readonly countEl = h("span", "story-stat story-count");
  private readonly picture = h("div", "duel story-battle story-picture");
  private readonly pictureCount = h("div", "count");
  private readonly more = h("span", "story-more");
  /** Seconds the shown paragraph still takes to appear. */
  private typing = 0;
  private readonly typeMarks: number[] = [];
  private typeElapsed = 0;
  private typeAt = 0;
  private entry: StoryEntry | null = null;
  private at = 0;
  private wait = IDLE;
  private timer = 0;
  private cutsLeft = 0;
  /** Heads the reader's awaited cut may take. */
  private aim: Aim = "any";
  private gap = 0;
  /** Whether the reader has acted since the shown paragraph appeared. */
  private answered = true;
  private ordinal = false;
  private counter = false;
  private count = false;
  private ordShown = false;
  private counterShown = false;
  private countShown = false;
  private lastOrd = "";
  private lastCounter = "";
  private aiming = false;
  /** Seconds left of the fade into the interlude. */
  private entering = 0;
  /** Whether a battle ran at the last refresh. */
  private fought = false;
  private fast = false;
  /** Index cuts seen on the stage. */
  private cuts = 0;
  /** Whether the awaited click grows the next held copy. */
  private growing = false;
  /** Whether regrowth keeps up with the running automatic cuts, and the cuts they made so far. */
  private grown = false;
  private cutsDone = 0;
  private readonly battleCount: HTMLElement | null;

  private readonly sound: HTMLButtonElement;

  constructor(
    private readonly stage: StoryStage,
    battle: HTMLElement,
    private readonly done: (e: StoryEntry) => void,
    private readonly audio: { on(): boolean; toggle(): void },
  ) {
    const skip = button("Skip", () => this.finish(), "story-skip", "Skip (Esc)");
    this.sound = button("", () => {
      audio.toggle();
      this.showSound();
    }, "story-sound");
    this.root.hidden = true;
    battle.classList.add("story-battle");
    this.battleCount = battle.querySelector<HTMLElement>(".count");
    this.picture.append(this.pictureCount);
    put(this.info, this.ordEl, this.counterEl, this.countEl);
    this.root.append(put(h("div", "story-corner"), this.sound, skip), battle, this.picture, this.info, this.text, this.more);
    this.root.addEventListener("pointermove", () => this.stage.wake());
    this.root.addEventListener("pointerdown", (e) => {
      this.stage.wake();
      if (e.target instanceof Node && this.sound.parentElement!.contains(e.target)) return;
      if (this.typing > 0) return;
      if (this.wait === CUT && this.stage.cutAt(e.clientX, e.clientY, this.aim)) this.resume();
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
        else if (this.typing > 0 || (e.code !== "Space" && e.code !== "Enter")) return;
        else if (this.wait === CLICK) this.resume();
      },
      { capture: true },
    );
  }

  get active(): boolean {
    return this.entry !== null;
  }

  /** Whether paragraphs and index cuts appear at once, without typing or growth. */
  get instant(): boolean {
    return this.fast;
  }

  set instant(on: boolean) {
    this.fast = on;
    this.stage.instant = on;
  }

  /** Index of the next beat to run. */
  get beat(): number {
    return this.at;
  }

  /** The reader's action the entry waits for, or null. */
  get pause(): "click" | "cut" | null {
    return this.typing > 0 ? null : this.wait === CLICK ? "click" : this.wait === CUT ? "cut" : null;
  }

  /** Takes the awaited click or `readerHead` cut; false when none is awaited. */
  answer(): boolean {
    const p = this.pause;
    if (p === null || (p === "cut" && !this.stage.cutReader(this.aim))) return false;
    this.resume();
    return true;
  }

  /** Share of the fade into the interlude that is done: the game fades out in the first half, the stage fades in over the second. */
  get entered(): number {
    return this.entry ? 1 - this.entering / ENTER_S : 1;
  }

  play(entry: StoryEntry): void {
    if (this.entry) return;
    this.entry = entry;
    this.at = 0;
    this.wait = IDLE;
    this.growing = false;
    this.answered = true;
    this.typing = 0;
    this.typeMarks.length = 0;
    this.typeElapsed = 0;
    this.typeAt = 0;
    this.pictureCount.style.fontSize = "";
    this.ordinal = this.counter = this.count = false;
    this.ordShown = this.counterShown = this.countShown = false;
    this.lastOrd = this.lastCounter = "";
    this.stage.clear();
    this.stage.wake();
    this.stage.setCounter(0);
    this.stage.law = regrowthOf("n");
    this.stage.layer.visible = true;
    this.text.innerHTML = "";
    setClass(this.text, "shown", false);
    this.entering = reducedMotion() ? 0 : ENTER_S;
    this.stage.fade.set(this.entering > 0 ? 0 : 1);
    setClass(this.root, "closing", true);
    this.refresh();
    this.showSound();
    this.root.hidden = false;
    // Workaround: a forced reflow lets the shown root fade in from transparent.
    void this.root.offsetWidth;
    setClass(this.root, "closing", false);
    document.body.classList.add(ON);
    this.advance();
  }

  private showSound(): void {
    const on = this.audio.on();
    this.sound.innerHTML = on ? ICON.soundOn : ICON.soundOff;
    const label = on ? "Sound on" : "Sound off";
    this.sound.setAttribute("aria-label", label);
    this.sound.title = label;
    setClass(this.sound, "on", on);
  }

  update(dt: number, pointerX: number, pointerY: number): void {
    if (!this.entry) return;
    if (this.entering > 0) {
      this.entering = Math.max(0, this.entering - dt);
      this.stage.fade.set(smooth(2 * this.entered - 1));
    }
    if (this.wait === CUT) this.stage.hover(pointerX, pointerY, this.aim);
    else this.stage.hover(Number.NaN, Number.NaN, "any");
    this.stage.update(dt, pointerX, pointerY);
    if (this.stage.battling !== this.fought || this.stage.revision !== this.cuts) this.refresh();
    const aiming = this.wait === CUT && this.typing <= 0 && this.stage.aimAt(pointerX, pointerY, this.aim) >= 0;
    if (aiming !== this.aiming) setClass(this.root, "aim", (this.aiming = aiming));
    if (this.typing > 0) {
      this.typeElapsed += dt;
      if (this.typeAt < this.typeMarks.length && this.typeMarks[this.typeAt]! <= this.typeElapsed) {
        const idx = this.typeAt;
        while (this.typeAt < this.typeMarks.length && this.typeMarks[this.typeAt]! <= this.typeElapsed) this.typeAt++;
        sound.play("type", NaN, (idx * 7) % 3 === 0 ? -1 : 0, 0.8 + ((idx * 13) % 5) * 0.05);
      }
      if ((this.typing -= dt) <= 0) this.refresh();
    }
    if (this.wait === HOLD && this.typing > 0) return;
    if (this.wait === HOLD || this.wait === CLOSING) {
      this.timer -= dt;
      if (this.wait === CLOSING) this.stage.fade.set(smooth(this.timer / CLOSE_S));
      if (this.timer > 0) return;
      if (this.wait === CLOSING) return this.close();
      this.wait = IDLE;
      this.advance();
    } else if (this.wait === BATTLE) {
      if (!this.stage.stopped) return;
      this.wait = IDLE;
      this.advance();
    } else if (this.wait === SETTLE) {
      if (this.stage.settling && !this.fast) return;
      this.wait = IDLE;
      this.advance();
    } else if (this.wait === CUTS) {
      if (this.stage.battling) return;
      this.timer -= dt;
      if (this.timer > 0) return;
      const L = STORY_LOOK;
      for (; this.timer <= 0 && this.cutsLeft > 0; this.cutsLeft--) {
        if (!this.stage.cutNext()) this.cutsLeft = 1;
        const fast = this.grown && ++this.cutsDone >= L.grownExact;
        this.gap = fast ? Math.max(L.grownMin, this.gap * L.grownRatio) : Math.max(L.cutMin, this.gap * L.cutRatio);
        this.timer += this.gap;
      }
      const fast = this.grown && this.cutsDone >= L.grownExact && this.cutsLeft > 0;
      this.stage.drawEvery(fast ? L.grownShow : 0);
      this.stage.keepUp(this.grown && this.cutsLeft > 0 ? (fast ? L.grownShow : this.gap) : 0);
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
    this.typeMarks.length = 0;
    this.typeAt = 0;
    setClass(this.root, "closing", true);
    setClass(this.more, "shown", false);
    document.body.classList.remove(ON);
    this.done(e);
  }

  /** Ends the entry at once, without fades or a record. */
  halt(): void {
    if (!this.entry) return;
    document.body.classList.remove(ON);
    setClass(this.root, "closing", false);
    this.close();
  }

  private close(): void {
    this.entry = null;
    this.wait = IDLE;
    this.root.hidden = true;
    this.stage.layer.visible = false;
    this.stage.fade.set(1);
    this.stage.clear();
  }

  private resume(): void {
    if (this.growing) this.stage.grow(1);
    this.growing = false;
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
          if (this.stage.settling && !this.fast && !reducedMotion()) {
            this.at--;
            this.wait = SETTLE;
            break;
          }
          setClass(this.text, "shown", false);
          // Workaround: a forced reflow restarts the fade for the new paragraph.
          void this.text.offsetWidth;
          this.text.innerHTML = b.html;
          this.typeMarks.length = 0;
          this.typeElapsed = 0;
          this.typeAt = 0;
          this.typing = reducedMotion() || this.instant ? 0 : typeOut(this.text, this.typeMarks);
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
        case "highlight":
          this.stage.highlight(b.leaf, b.stage);
          break;
        case "fall":
          this.stage.fall();
          break;
        case "grow":
          this.stage.grow(b.copies ?? Infinity);
          break;
        case "cut":
          this.cutsLeft = b.times;
          this.gap = this.timer = STORY_LOOK.cutFirst;
          this.grown = b.grown === true;
          this.cutsDone = 0;
          this.stage.keepUp(this.grown ? this.gap : 0);
          this.wait = CUTS;
          break;
        case "wait":
          if (b.until === "battle") {
            this.stage.stopAt(b.mark);
            if (this.stage.striking) this.wait = BATTLE;
            break;
          }
          if (b.until === "grow") {
            this.growing = this.stage.holding;
            if (this.growing) this.wait = CLICK;
            else this.answered = true;
            break;
          }
          this.aim = b.aim;
          if (b.until === "cut") this.stage.holdAfter(b.hold ?? Infinity);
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
      }
    }
    this.refresh();
  }

  private refresh(): void {
    this.cuts = this.stage.revision;
    if (this.fought && !this.stage.battling && this.battleCount) this.pictureCount.style.fontSize = getComputedStyle(this.battleCount).fontSize;
    this.fought = this.stage.battling;
    const shown = this.stage.shown && !this.stage.battling;
    const picture = shown && this.counter ? this.stage.pictureHtml : "";
    const showOrd = shown && this.ordinal;
    const showCounter = shown && this.counter && !picture;
    const count = showCounter && this.count ? this.stage.countHtml() : "";
    const showCount = count !== "";
    setShown(this.ordEl, showOrd);
    if (showOrd) {
      const html = this.stage.ordinalHtml();
      setHtml(this.ordEl, html);
      if (!this.ordShown) replay(this.ordEl, "intro");
      else if (html !== this.lastOrd) replay(this.ordEl, "tick");
      this.lastOrd = html;
    }
    this.ordShown = showOrd;
    setShown(this.counterEl, showCounter);
    if (showCounter) {
      const val = this.stage.counterHtml();
      setHtml(this.counterEl, `<span class="story-stat-k">n</span> <b>${val}</b>`);
      if (!this.counterShown) replay(this.counterEl, "intro");
      else if (val !== this.lastCounter) replay(this.counterEl, "tick");
      this.lastCounter = val;
    }
    this.counterShown = showCounter;
    setShown(this.countEl, showCount);
    if (showCount) {
      setHtml(this.countEl, `→ ${count}`);
      if (!this.countShown) replay(this.countEl, "intro");
    }
    this.countShown = showCount;
    setHtml(this.pictureCount, picture);
    setShown(this.picture, picture !== "");
    this.stage.reserve(picture ? this.picture.getBoundingClientRect().bottom + STORY_LOOK.reserveGap : 0);
    const hint = this.typing > 0 ? "" : this.wait === CLICK ? (this.growing ? REPEAT : GO_ON) : this.wait === CUT ? CUT_HINT[this.aim] : "";
    if (hint) setText(this.more, hint);
    setClass(this.more, "shown", hint !== "");
    this.stage.paused = this.wait === CLICK;
  }
}

/** Plays due interludes and the opening of a save that has not begun. */
export function storyDirector(player: StoryPlayer, blocked: () => boolean, toast: (text: string) => void): { update(s: State, now: number): void } {
  const watch = new StoryWatch(story());
  let checked: State | null = null;
  let since = 0;
  return {
    update: (s, now) => {
      const debug = debugShown();
      watch.step(s, debug, (e) => toast(`Journal · ${e.title}`));
      if (player.active) return;
      if (checked !== s) {
        checked = s;
        const first = opening(s, story(), debug);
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
      const entry = story().find((e) => e.id === id);
      if (entry && (debug || !entry.draft)) player.play(entry);
      else s.story.due.shift();
    },
  };
}
