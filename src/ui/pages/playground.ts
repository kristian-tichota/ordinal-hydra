import { MILESTONES, type MilestoneSpec, NUMERALS, OPPONENTS, PUZZLES, TOYS, TOY_GLYPHS } from "../../config";
import type { State } from "../../game/state";
import type { Box, Game } from "../contract";
import { button, h, put, setClass, setHtml, setShown, setText } from "../dom";
import { glyphSvg, prose } from "../format";
import { texHtml } from "../tex";
import { line, liveTip, section } from "../kit";
import { type Page, TAB, type Tabs } from "../tabs";

const TAME = "Regrowth 0 or 1: $\\text{count} \\leq \\text{start counter} + \\text{root necks}$";
const CARD_GAP = 28;
const CARD_W = 300;
const EDGE = 8;
const LABEL_W = 96;
const LABEL_GAP = 4;
const TIGHT_GAP = 78;
const ROW_DROP = 18;
const MAX_ROWS = 3;
const NUDGE = 8;

/** Appends a card row: a rule label and its value. */
function rule(parent: HTMLElement, label: string, tip: string): HTMLElement {
  const value = h("span", "grow");
  const row = parent.appendChild(put(h("div", "row plaque-rule"), h("span", "name", label), value));
  row.title = tip;
  return value;
}

/** Moves a fixed element to a screen point, writing only on change. */
function moveTo(el: HTMLElement, x: number, y: number): void {
  const left = `${Math.round(x)}px`;
  const top = `${Math.round(y)}px`;
  if (el.style.left !== left) el.style.left = left;
  if (el.style.top !== top) el.style.top = top;
}

/** Creates the Playground tab: ordinals reached and toys in the panel, labels on stage. */
export function playgroundPage(game: Game, tabs: Tabs, viewport: () => Box): Page {
  const root = h("section", "page");
  const miles = line(root, "Ordinals reached");
  miles.el.title = `${MILESTONES.filter((m) => m.at !== null).length} of ${MILESTONES.length} ordinals are currently reachable. Reached ordinals stay unlocked after resets.`;
  const toySec = section(root, "Toys");
  const toys = TOYS.map((t) => {
    const row = toySec.box.appendChild(h("div", "row pg-toy-row"));
    row.innerHTML = `${glyphSvg(TOY_GLYPHS[t.id], "g")}<span class="name">${t.name}</span><span class="grow faint">${t.feat}</span>`;
    if (t.id === "bubbles" || t.id === "hoop") {
      const required = PUZZLES.filter((p) => p.kind === (t.id === "bubbles" ? "arms" : "contest"));
      liveTip(row, (s) => `${required.filter((p) => s.puzzles.includes(p.id)).length} of ${required.length} ${t.id === "bubbles" ? "score puzzles with tools" : "contests"} solved.`, (s) => s.playground.toys.includes(t.id));
    }
    if (t.id === "kite") {
      const goals = OPPONENTS.reduce((n, o) => n + o.tiers.length, 0);
      liveTip(row, (s) => `${OPPONENTS.reduce((n, o) => n + s.arena.tiers[o.id], 0)} of ${goals} Arena goals reached.`, (s) => s.playground.toys.includes(t.id));
    }
    return row;
  });

  const stage = h("div", "pg-stage");
  stage.hidden = true;
  document.body.append(stage);
  const labels = MILESTONES.map((_, i) => {
    const b = stage.appendChild(button("", () => game.playgroundPick(game.playgroundPicked() === i ? -1 : i), "pg-label"));
    b.dataset["mood"] = "grow";
    return b;
  });
  const spotX = new Float64Array(MILESTONES.length);
  /** Returns the distance from label i to its nearest neighbour. */
  const neighbourGap = (i: number): number => {
    let gap = 2 * LABEL_W;
    if (i > 0 && Number.isFinite(spotX[i - 1])) gap = Math.min(gap, Math.abs(spotX[i] - spotX[i - 1]));
    if (i + 1 < spotX.length && Number.isFinite(spotX[i + 1])) gap = Math.min(gap, Math.abs(spotX[i + 1] - spotX[i]));
    return gap;
  };
  const boxL = new Float64Array(MILESTONES.length);
  const boxR = new Float64Array(MILESTONES.length);
  const boxT = new Float64Array(MILESTONES.length);
  const boxB = new Float64Array(MILESTONES.length);
  /** Places each label under its hydra on the first row free of earlier labels, nudged right by at most NUDGE px. */
  const placeLabels = (): void => {
    const controls = document.querySelector<HTMLElement>(".actions");
    const floor = controls && !controls.hidden ? controls.getBoundingClientRect().top - LABEL_GAP : window.innerHeight - LABEL_GAP;
    let placed = 0;
    for (let i = 0; i < labels.length; i++) {
      const spot = game.playgroundSpot(i);
      if (!spot) continue;
      const b = labels[i];
      const half = b.offsetWidth / 2;
      const tall = b.offsetHeight;
      let x = spot.x;
      let y = spot.foot + 4;
      for (let row = 0; row < MAX_ROWS; row++) {
        y = spot.foot + 4 + row * ROW_DROP;
        let shift = 0;
        for (let k = 0; k < placed; k++) if (spot.x + half > boxL[k] && spot.x - half < boxR[k] && y + tall > boxT[k] && y < boxB[k]) shift = Math.max(shift, boxR[k] - spot.x + half);
        if (shift <= NUDGE) {
          x = spot.x + shift;
          break;
        }
      }
      y = Math.min(y, floor - tall);
      moveTo(b, x, y);
      boxL[placed] = x - half;
      boxR[placed] = x + half;
      boxT[placed] = y;
      boxB[placed] = y + tall;
      placed++;
    }
  };
  const card = stage.appendChild(h("div", "card plaque pg-card"));
  const close = button("×", () => game.playgroundPick(-1), "small pg-close");
  const title = h("div", "title");
  const name = h("span");
  const ord = h("span", "side");
  put(title, name, ord, close);
  const alias = h("div", "faint plaque-alias");
  const rules = h("div", "plaque-rules");
  const fast = rule(rules, "Regrowth = current counter", "The counter starts at n. Each root head adds 1. Each deeper cut regrows as many copies as the current counter.");
  const steady = rule(rules, "Constant regrowth = c", "The counter starts at n₀. Each deeper cut regrows c copies, even as the counter increases.");
  const same = rules.appendChild(h("div", "faint plaque-same"));
  same.title = "At this larger ordinal, constant regrowth gives a count comparable to counter-based regrowth here.";
  const tame = h("div", "faint plaque-tame");
  tame.innerHTML = prose(TAME);
  put(card, title, alias, rules, tame);

  let seen = -1;
  const reachedAt = (s: State, m: MilestoneSpec): boolean => s.playground.milestones.includes(m.id);

  /** Fills the card of milestone i and sets it above or beside its hydra. */
  const showCard = (i: number): void => {
    const m = MILESTONES[i];
    const spot = game.playgroundSpot(i);
    if (!spot) return setShown(card, false);
    setShown(card, true);
    setHtml(name, `<span class="num">${NUMERALS[i]}</span>${m.name}`);
    setHtml(ord, `<span>${texHtml(m.ord)}</span>`);
    setHtml(alias, texHtml(m.alias));
    setShown(alias, m.alias !== "");
    setHtml(fast, prose(m.fast));
    setHtml(steady, prose(m.steady));
    setHtml(same, m.same ? `catches up ${m.same.replace(/ (.*)$/, (_, x: string) => ` ${texHtml(x)}`)}` : "");
    setShown(same, m.same !== "");
    const tall = card.getBoundingClientRect().height;
    const v = viewport();
    const lo = v.x + EDGE;
    const hi = v.x + v.w - EDGE - CARD_W;
    const top = v.y + EDGE;
    const above = spot.top - CARD_GAP - tall;
    const centred = Math.min(hi, Math.max(lo, spot.x - CARD_W / 2));
    if (above >= top) return moveTo(card, centred, above);
    const y = Math.min(Math.max(top, spot.top), v.y + v.h - EDGE - tall);
    if (spot.x + CARD_GAP <= hi) return moveTo(card, spot.x + CARD_GAP, y);
    if (spot.x - CARD_GAP - CARD_W >= lo) return moveTo(card, spot.x - CARD_GAP - CARD_W, y);
    moveTo(card, centred, top);
  };

  return {
    root,
    shown: (open) => {
      setShown(stage, open);
      game.playground(open);
    },
    watch: (s) => {
      const n = s.playground.milestones.length + s.playground.toys.length;
      if (tabs.primed && seen >= 0 && n > seen) tabs.flag(TAB.playground);
      seen = n;
    },
    update: (s) => {
      let reached = 0;
      const picked = game.playgroundPicked();
      let least = Infinity;
      for (let i = 0; i < MILESTONES.length; i++) {
        spotX[i] = game.playgroundSpot(i)?.x ?? NaN;
        if (i > 0 && Number.isFinite(spotX[i]) && Number.isFinite(spotX[i - 1])) least = Math.min(least, Math.abs(spotX[i] - spotX[i - 1]));
      }
      const tight = least < TIGHT_GAP;
      setClass(stage, "tight", tight);
      MILESTONES.forEach((m, i) => {
        const on = reachedAt(s, m);
        if (on) reached++;
        const b = labels[i];
        const spot = game.playgroundSpot(i);
        setShown(b, spot !== null);
        if (!spot) return;
        const room = tight ? LABEL_W : Math.min(LABEL_W, neighbourGap(i) - LABEL_GAP);
        const width = `${Math.max(0, Math.round(room))}px`;
        if (b.style.maxWidth !== width) b.style.maxWidth = width;
        setHtml(b, on ? `<b class="pg-ord">${texHtml(m.ord)}</b><span class="pg-name">${m.name}</span>` : "<b>?</b>");
        setClass(b, "reached", on);
        setClass(b, "picked", on && i === picked);
        b.disabled = !on;
      });
      if (!stage.hidden) placeLabels();
      setText(miles.value, `${reached} / ${MILESTONES.length}`);
      TOYS.forEach((t, k) => setClass(toys[k], "owned", s.playground.toys.includes(t.id)));
      if (picked >= 0 && reachedAt(s, MILESTONES[picked])) showCard(picked);
      else setShown(card, false);
    },
  };
}
