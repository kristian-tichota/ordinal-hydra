import { CHALLENGES, CORE, INCREMENTY_UPGRADES, OPPONENTS, PERKS, PerkId, RAGE, REGROWTH, UPGRADES, VIGOR } from "../config";
import { canBoost, canComplete, canEnter, canManifold, canMaximize, incrementyAvailable, upgradeAvailable } from "../game/actions";
import { PERK_IDS, gateMet, goalStrength, hasPerk, hydraNumber, hydraOrd, laurels, laurelsEarned, vigorCost } from "../game/arena";
import {
  autoCost,
  base,
  boostBulk,
  boostCost,
  boosters,
  canMarkup,
  challengeGoal,
  challengeReward,
  dynamicValue,
  factorCost,
  factorLevelMult,
  factorMult,
  has,
  inChal,
  incrementyCost,
  incrementyMult,
  incrementyRate,
  manifoldEffect,
  manifoldGoal,
  markupGain,
  markupMult,
  passiveOp,
  psiMode,
  quadrupler,
  shiftAllowed,
  shiftCost,
  spentBoosters,
  tier1Mult,
  tier2Speed,
  vigorMult,
} from "../game/rules";
import type { State } from "../game/state";
import { Style, strengthHtml } from "../math/battle";
import { numText } from "../math/magnitude";
import { ceilOrd, toHtml } from "../math/ordinal";
import { psiHtml } from "../math/psi";
import { add as put, button, h, setClass, setHtml, setOff, setShown, setText } from "./dom";

export interface Game {
  s: State;
  successor(): void;
  maximize(): void;
  markup(): void;
  maxAll(): void;
  buySucc(): void;
  buyLim(): void;
  buyFactor(i: number): void;
  shift(): void;
  boost(): void;
  refund(): void;
  upgrade(u: number): void;
  buyIncrementy(i: number): void;
  maxIncrementy(): void;
  manifold(): void;
  enter(c: number): void;
  exit(): void;
  complete(): void;
  duel(style: Style): void;
  buyRegrowth(): void;
  pickRegrowth(rank: number): void;
  buyRage(): void;
  buyVigor(): void;
  toggleTheme(): void;
  exportSave(): string;
  importSave(text: string): boolean;
  hardReset(): void;
  dueling(): boolean;
  toast(text: string): void;
}

export interface Ui {
  update(): void;
  toast(text: string): void;
  viewport(): { x: number; y: number; w: number; h: number };
  opTarget(): { x: number; y: number };
  showTab(index: number): void;
  tabKey(n: number): void;
  press: { boost(): void; refund(): void };
  holdTargets: { successor: HTMLButtonElement; maximize: HTMLButtonElement };
  duel: { root: HTMLElement; who: HTMLElement; count: HTMLElement; verdict: HTMLElement };
}

export const TAB = { markup: 0, boosters: 1, challenges: 2, arena: 3, options: 4 } as const;

const ARM_MS = 2500;
const ARM_GAP_MS = 300;
const GEAR =
  '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true"><circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" stroke-width="3.6" stroke-dasharray="3.22 3.22"/><circle cx="12" cy="12" r="5.6" fill="none" stroke="currentColor" stroke-width="2.6"/></svg>';
const LEAF = '<i class="dot laurel"></i>';
const BOOSTER = '<i class="dot booster"></i>';
const INC = '<i class="dot inc"></i>';
const PIP = '<i class="dot pip"></i>';

const fmt = (x: number): string => numText(x, true);
const esc = (t: string): string => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const prose = (t: string): string => esc(t).replace(/\b\d+(?:\.\d+)?e\d+\b/g, (m) => numText(Number(m), true));

/** Formats seconds as a short duration with one unit. */
export function duration(sec: number): string {
  if (!Number.isFinite(sec)) return "∞";
  if (sec < 90) return `${Math.ceil(sec)} s`;
  if (sec < 5400) return `${Math.round(sec / 60)} min`;
  if (sec < 172800) return `${(sec / 3600).toFixed(1)} h`;
  if (sec < 3.16e7) return `${(sec / 86400).toFixed(1)} d`;
  return `${fmt(sec / 3.156e7)} y`;
}

function incrementyReady(s: State): boolean {
  if (s.incrementy <= 0 || !has(s, 8)) return false;
  for (let i = 0; i < INCREMENTY_UPGRADES.length; i++) if (incrementyAvailable(s, i)) return true;
  return canManifold(s);
}

function targetHtml(s: State, cost: number): string {
  if (s.op >= cost) return "✓";
  if (cost >= CORE.overflowOp) return psiHtml(cost);
  const needed = Math.max(1, (cost - s.op) / markupMult(s));
  return toHtml(ceilOrd(needed, base(s)), 1, 3);
}

function nextGoal(s: State): { name: string; cost: number } | null {
  if (s.challenge > 0) return { name: `Challenge ${s.challenge}`, cost: challengeGoal(s) };
  if (shiftAllowed(s) && Number.isFinite(shiftCost(s))) return { name: "Factor Shift", cost: shiftCost(s) };
  if (s.boostUnlocked) return { name: "Factor Boost", cost: boostCost(s) };
  return null;
}

function progress(s: State, cost: number): number {
  const have = s.op + (canMarkup(s) && s.op < CORE.overflowOp ? markupGain(s) : 0);
  if (have >= cost) return 1;
  if (cost >= CORE.overflowOp && have >= 4e270) return Math.log(have / 3e270) / Math.log(cost / 3e270);
  return Math.max(0, Math.log10(have + 1) / Math.log10(cost + 1));
}

function eta(s: State, cost: number): number {
  if (s.op >= cost) return 0;
  if (s.op >= CORE.overflowOp && has(s, 2) && has(s, 3) && s.autoMax && s.autoMarkup) return (cost - s.op) / (tier2Speed(s) * 1e270);
  const rate = Math.max(passiveOp(s), s.run.ms > 500 ? markupGain(s) / (s.run.ms / 1000) : 0);
  return rate > 0 ? (cost - s.op) / rate : Infinity;
}

export function buildUi(game: Game): Ui {
  const app = document.getElementById("app")!;
  const updaters: (() => void)[] = [];
  const each = (fn: () => void): void => void updaters.push(fn);

  const toasts = h("div", "toasts");
  const toast = (text: string): void => {
    const t = h("div", "toast", text);
    toasts.append(t);
    while (toasts.childElementCount > 4) toasts.firstElementChild!.remove();
    setTimeout(() => t.remove(), 4000);
  };

  let armed: HTMLButtonElement | null = null;
  let armedAt = 0;
  const disarm = (): void => {
    armed?.classList.remove("arm");
    armed = null;
  };
  const guarded = (label: string, cls: string, name: string, act: () => void): { b: HTMLButtonElement; press: () => void } => {
    const press = (): void => {
      if (b.disabled) return;
      const now = performance.now();
      if (armed === b) {
        if (now - armedAt < ARM_GAP_MS) return;
        disarm();
        return act();
      }
      disarm();
      armed = b;
      armedAt = now;
      b.classList.add("arm");
      if (!b.offsetParent) toast(`${name}?`);
    };
    const b = button(label, press, cls);
    return { b, press };
  };
  each(() => {
    if (armed && (armed.disabled || performance.now() - armedAt > ARM_MS)) disarm();
  });

  const section = (parent: HTMLElement, title: string, extra?: HTMLElement): { box: HTMLElement; value: HTMLElement } => {
    const box = h("div", "sec");
    const head = h("h3");
    const value = h("span", "val");
    put(head, h("span", "", title), value);
    if (extra) head.append(extra);
    box.append(head);
    parent.append(box);
    return { box, value };
  };
  const line = (parent: HTMLElement, name: string, action?: HTMLButtonElement): { el: HTMLElement; label: HTMLElement; value: HTMLElement } => {
    const el = h("div", "row");
    const label = h("span", "name", name);
    const value = h("span", "grow");
    put(el, label, value);
    if (action) el.append(action);
    parent.append(el);
    return { el, label, value };
  };

  const hud = h("header", "hud");
  const hardy = h("div", "hardy");
  const chips = h("div", "chips");
  const opChip = h("span", "chip");
  const laurelChip = h("span", "chip");
  const challengeChip = h("span", "chip warn");
  const metric = h("div", "metric");
  const metricText = h("div");
  const metricBar = h("div", "bar");
  const metricFill = h("i");
  const meter = h("div", "note");
  put(metricBar, metricFill);
  put(metric, metricText, metricBar, meter);
  put(chips, opChip, laurelChip, challengeChip);
  put(hud, hardy, chips, metric);

  let cacheKey = "";
  let cacheHtml = "";
  let fitWidth = 0;
  const fitHardy = (): void => {
    hardy.style.setProperty("--fit", "1");
    const over = hardy.scrollWidth / Math.max(1, hardy.clientWidth);
    if (over > 1.001) hardy.style.setProperty("--fit", Math.max(0.4, 0.98 / over).toFixed(3));
  };
  each(() => {
    const s = game.s;
    const b = base(s);
    const key = `${s.ord}|${s.over}|${b}`;
    const changed = key !== cacheKey;
    if (changed) {
      cacheKey = key;
      const psi = psiMode(s);
      const label = psi ? psiHtml(s.ord) : toHtml(hydraOrd(s), 4);
      const number = psi ? "" : ` <span class="eq">= ${strengthHtml(hydraNumber(s))}</span>`;
      cacheHtml = `H<sub>${label}</sub>(${b})${number}`;
    }
    setHtml(hardy, cacheHtml);
    if (changed || hardy.clientWidth !== fitWidth) {
      fitHardy();
      fitWidth = hardy.clientWidth;
    }
    setShown(opChip, s.markupUnlocked || s.boostUnlocked || s.shifts > 0 || canMarkup(s));
    setHtml(opChip, `<i class="dot op"></i>${fmt(s.op)} OP`);
    setShown(laurelChip, laurelsEarned(s) > 0);
    setHtml(laurelChip, `${LEAF}${laurels(s)}`);
    setShown(challengeChip, s.challenge > 0);
    setText(challengeChip, `Challenge ${s.challenge}`);
    setClass(challengeChip, "ready", canComplete(s));
    const goal = nextGoal(s);
    const showTarget = !!goal && (s.challenge > 0 ? hasPerk(s, "challengeTarget") : hasPerk(s, "target"));
    const showBar = !!goal && hasPerk(s, "bar");
    const showEta = !!goal && hasPerk(s, "eta");
    setShown(metricText, showTarget || showEta);
    setShown(metricBar, showBar);
    if (goal) {
      let text = showTarget ? `${goal.name} <span class="label strong">${targetHtml(s, goal.cost)}</span>` : "";
      if (showEta) text += `${showTarget ? " · " : `${goal.name} `}≈ ${duration(eta(s, goal.cost))}`;
      setHtml(metricText, text);
      if (showBar) metricFill.style.width = `${(progress(s, goal.cost) * 100).toFixed(1)}%`;
    }
    const metered = hasPerk(s, "markupMeter") && s.op < CORE.overflowOp && s.run.ms > 1000;
    setShown(meter, metered);
    if (metered) setHtml(meter, `${fmt(markupGain(s) / (s.run.ms / 1000))} OP/s · best ${fmt(s.run.bestRate)}`);
  });

  const actions = h("div", "actions");
  const succSmall = h("small");
  const markupSmall = h("small");
  const bSucc = button("Successor", () => game.successor(), "big");
  const bMax = button("Maximize", () => game.maximize(), "big");
  const bMarkup = button("Markup", () => game.markup(), "big primary");
  bSucc.title = "Space";
  bMax.title = "F";
  bMarkup.title = "Enter";
  bSucc.append(succSmall);
  bMarkup.append(markupSmall);
  put(actions, bSucc, bMax, bMarkup);
  each(() => {
    const s = game.s;
    const limited = inChal(s, 6) || s.challenge === 8;
    setShown(succSmall, limited);
    if (limited) setText(succSmall, numText(Math.max(0, Math.round(s.clicksLeft))));
    setOff(bSucc, s.clicksLeft < 0.5);
    setOff(bMax, !canMaximize(s));
    const can = canMarkup(s);
    setOff(bMarkup, !can);
    setHtml(markupSmall, can ? `+${fmt(Math.max(0, s.op >= CORE.overflowOp ? markupGain(s) - s.op : markupGain(s)))}<span class="unit"> OP</span>` : fmt(CORE.markupNumber));
  });

  const panel = h("aside", "panel");
  const tabs = h("nav", "tabs");
  const pages: HTMLElement[] = [];
  const tabButtons: HTMLButtonElement[] = [];
  const tabOpen: ((s: State) => boolean)[] = [];
  let current: number = TAB.options;
  let folded = true;
  let primed = false;
  const fold = (on: boolean): void => {
    folded = on;
    setClass(app, "fold", on);
    pages.forEach((p, j) => setShown(p, !on && j === current));
    tabButtons.forEach((t, j) => setClass(t, "on", !on && j === current));
  };
  const showTab = (i: number): void => {
    if (!tabOpen[i]?.(game.s)) return;
    current = i;
    setShown(tabButtons[i], true);
    setClass(tabButtons[i], "new", false);
    fold(false);
  };
  const page = (name: string, visible: (s: State) => boolean): HTMLElement => {
    const i = pages.length;
    const p = h("section", "page");
    const t = button(name, () => (i === current && !folded ? fold(true) : showTab(i)));
    pages.push(p);
    tabButtons.push(t);
    tabOpen.push(visible);
    tabs.append(t);
    each(() => {
      const on = visible(game.s);
      if (on && t.hidden && primed) setClass(t, "new", true);
      setShown(t, on);
      if (!on && current === i) {
        current = TAB.options;
        fold(true);
      }
    });
    return p;
  };
  put(panel, tabs);

  const markupPage = page("Markup", (s) => s.markupUnlocked || s.boostUnlocked || s.shifts > 0);
  {
    const bAll = button("Max All", () => game.maxAll(), "small green");
    bAll.title = "M";
    const tier1 = section(markupPage, "Tier 1", bAll);
    const bS = button("", () => game.buySucc());
    const bL = button("", () => game.buyLim());
    const succ = line(tier1.box, "Successor", bS);
    const lim = line(tier1.box, "Maximize", bL);
    const factors = section(markupPage, "Factors");
    const factorRows = Array.from({ length: 7 }, (_, i) => {
      const buy = button("", () => game.buyFactor(i));
      return { ...line(factors.box, `Factor ${i + 1}`, buy), buy };
    });
    const extras = h("div", "tags");
    const quadTag = h("span", "tag");
    const dynTag = h("span", "tag");
    const vigorTag = h("span", "tag");
    put(extras, quadTag, dynTag, vigorTag);
    factors.box.append(extras);
    const bShift = button("", () => game.shift(), "gold");
    bShift.title = "S";
    const shiftBox = h("div", "sec");
    markupPage.append(shiftBox);
    const shift = line(shiftBox, "Factor Shift", bShift);
    each(() => {
      const s = game.s;
      const mult = tier1Mult(s);
      const rate = (n: number): string => (n >= CORE.overflowOp ? "∞" : fmt(n * mult));
      setHtml(tier1.value, `×${fmt(mult)}`);
      setHtml(succ.value, `<b>${fmt(s.succAuto)}</b><span class="faint"> · ${rate(s.succAuto)}/s</span>`);
      setHtml(lim.value, `<b>${fmt(s.limAuto)}</b><span class="faint"> · ${rate(s.limAuto)}/s</span>`);
      const over = s.op > CORE.overflowOp && !inChal(s, 1);
      const costS = autoCost(s, s.succAuto);
      const costL = autoCost(s, s.limAuto);
      setHtml(bS, over ? "Max" : `${fmt(costS)} OP`);
      setHtml(bL, over ? "Max" : `${fmt(costL)} OP`);
      setOff(bS, !over && s.op < costS);
      setOff(bL, !over && s.op < costL);
      setShown(factors.box, s.factors.length > 0);
      setHtml(factors.value, `×${fmt(factorMult(s))}`);
      for (let i = 0; i < 7; i++) {
        const r = factorRows[i];
        const owned = i < s.factors.length;
        setShown(r.el, owned);
        if (!owned) continue;
        const cost = factorCost(i, s.factors[i]);
        setHtml(r.value, `<b>×${fmt(factorLevelMult(s, i))}</b>`);
        setHtml(r.buy, Number.isFinite(cost) ? `${fmt(cost)} OP` : "✓");
        setOff(r.buy, s.op < cost || inChal(s, 2));
      }
      const quad = quadrupler(s);
      setShown(quadTag, quad > 1);
      setText(quadTag, `Quadrupler ×${quad}`);
      setShown(dynTag, s.dynamicUnlocked);
      setText(dynTag, `Dynamic Factor ×${dynamicValue(s).toFixed(3)}`);
      setShown(vigorTag, s.arena.vigor > 0);
      setText(vigorTag, `Vigor ×${vigorMult(s).toFixed(2)}`);
      setShown(extras, quad > 1 || s.dynamicUnlocked || s.arena.vigor > 0);
      const cost = shiftCost(s);
      setShown(shiftBox, !(s.boostUnlocked && s.shifts >= 7));
      setText(shift.value, String(s.shifts));
      setHtml(bShift, Number.isFinite(cost) && shiftAllowed(s) ? `${fmt(cost)} OP` : "∞");
      setOff(bShift, s.op < cost || !shiftAllowed(s));
    });
  }

  const boostPage = page("Boosters", (s) => s.boostUnlocked);
  const pressBoost = guarded("", "gold", "Factor Boost", () => game.boost());
  const pressRefund = guarded("", "", "Refund", () => game.refund());
  const upBox = h("div");
  const incBox = h("div");
  {
    pressBoost.b.title = "B";
    pressRefund.b.title = "R";
    const count = line(boostPage, "Boosters", pressRefund.b);
    const boost = line(boostPage, "Factor Boost", pressBoost.b);
    const nav = h("nav", "subtabs");
    const bUp = button("Upgrades", () => showSub(false));
    const bInc = button("Incrementy", () => showSub(true));
    const showSub = (inc: boolean): void => {
      setShown(upBox, !inc);
      setShown(incBox, inc);
      setClass(bUp, "on", !inc);
      setClass(bInc, "on", inc);
      if (inc) setClass(bInc, "new", false);
    };
    put(nav, bUp, bInc);
    put(boostPage, nav, upBox, incBox);
    showSub(false);
    const grid = h("div", "grid4");
    const ups = UPGRADES.map((spec, i) => {
      const b = button("", () => game.upgrade(i + 1), "up");
      const need = spec.completions ? ` · ${PIP}${spec.completions}` : "";
      const cost = spec.locked ? "—" : spec.free ? `≥ ${spec.cost}${need}` : `${BOOSTER}${spec.cost}`;
      b.innerHTML = `${prose(spec.text)}<b>${cost}</b>`;
      grid.append(b);
      return b;
    });
    upBox.append(grid);
    const tier2 = section(upBox, "Tier 2");
    const bAutoMax = button("", () => (game.s.autoMax = !game.s.autoMax), "toggle");
    const bAutoMarkup = button("", () => (game.s.autoMarkup = !game.s.autoMarkup), "toggle");
    const autoMax = line(tier2.box, "Max All", bAutoMax);
    const autoMarkup = line(tier2.box, "Markup", bAutoMarkup);
    each(() => {
      const s = game.s;
      const spent = spentBoosters(s);
      setHtml(count.value, `<b>${boosters(s)}</b>`);
      setHtml(pressRefund.b, `Refund · ${spent}`);
      setOff(pressRefund.b, spent === 0);
      const bulk = boostBulk(s);
      const gain = ((s.boosts + bulk) * (s.boosts + bulk + 1)) / 2 - (s.boosts * (s.boosts + 1)) / 2;
      setHtml(boost.label, `Factor Boost <span class="faint">${s.boosts}</span>`);
      setHtml(boost.value, `<span class="label strong">${psiHtml(boostCost(s))}</span>`);
      setHtml(pressBoost.b, `+${bulk > 0 ? gain : s.boosts + 1}`);
      setOff(pressBoost.b, !canBoost(s));
      setClass(pressBoost.b, "spill", canBoost(s) && incrementyReady(s));
      const inc = has(s, 8);
      if (inc && nav.hidden && primed) {
        setClass(bInc, "new", true);
        if (folded || current !== TAB.boosters) setClass(tabButtons[TAB.boosters], "new", true);
      }
      setShown(nav, inc);
      if (!inc && upBox.hidden) showSub(false);
      UPGRADES.forEach((spec, i) => {
        const owned = has(s, i + 1);
        setClass(ups[i], "bought", owned);
        setClass(ups[i], "locked", !!spec.locked);
        setOff(ups[i], owned || !upgradeAvailable(s, i + 1));
      });
      const speed = fmt(tier2Speed(s));
      setShown(tier2.box, has(s, 2) || has(s, 3));
      setShown(autoMax.el, has(s, 2));
      setShown(autoMarkup.el, has(s, 3));
      setHtml(autoMax.value, `<span class="faint">${speed}/s</span>`);
      setHtml(autoMarkup.value, `<span class="faint">${speed}/s</span>`);
      setText(bAutoMax, s.autoMax ? "On" : "Off");
      setText(bAutoMarkup, s.autoMarkup ? "On" : "Off");
      setClass(bAutoMax, "off", !s.autoMax);
      setClass(bAutoMarkup, "off", !s.autoMarkup);
    });
  }

  const challengePage = page("Challenges", (s) => has(s, 4));
  {
    const bExit = button("Exit", () => game.exit());
    const bDone = button("Complete", () => game.complete(), "green");
    const control = h("div", "row control");
    put(control, bExit, bDone);
    challengePage.append(control);
    const cards = CHALLENGES.map((spec, i) => {
      const card = h("div", "card");
      const title = h("div", "title");
      const pips = h("span", "pips");
      const dots = [0, 1, 2].map(() => pips.appendChild(h("i")));
      const mult = h("span", "mult");
      const right = h("span", "right");
      put(right, pips, mult);
      put(title, h("span", "", `Challenge ${i + 1}`), right);
      const rule = h("div", "tags");
      rule.innerHTML = spec.rule
        .split(" · ")
        .map((r) => `<span class="tag">${prose(r)}</span>`)
        .join("");
      const reward = h("div", "reward");
      reward.innerHTML = prose(spec.reward);
      const go = guarded("Enter", "", `Challenge ${i + 1}`, () => game.enter(i + 1));
      const goal = h("span", "grow goal");
      const foot = h("div", "row");
      put(foot, go.b, goal);
      put(card, title, rule, reward, foot);
      challengePage.append(card);
      return { card, dots, mult, goal, go: go.b, foot };
    });
    each(() => {
      const s = game.s;
      setShown(control, s.challenge > 0);
      setOff(bDone, !canComplete(s));
      cards.forEach((c, i) => {
        const done = s.completions[i];
        setClass(c.card, "active", s.challenge === i + 1);
        c.dots.forEach((d, j) => setClass(d, "won", j < done));
        setText(c.mult, `×${challengeReward(s, i).toFixed(2)}`);
        const goal = challengeGoal(s, i + 1);
        setShown(c.foot, Number.isFinite(goal));
        setHtml(c.goal, `${fmt(goal)} OP`);
        setOff(c.go, !canEnter(s, i + 1));
      });
    });
  }

  {
    const bMax = button("Max", () => game.maxIncrementy(), "green");
    bMax.title = "I";
    const amount = line(incBox, "Incrementy", bMax);
    const tags = h("div", "tags");
    const multTag = h("span", "tag");
    tags.append(multTag);
    incBox.append(tags);
    const grid = h("div", "grid3");
    const cells = INCREMENTY_UPGRADES.map((spec, i) => {
      const b = button("", () => game.buyIncrementy(i), "up");
      const text = h("span");
      text.innerHTML = prose(spec.text);
      const cost = h("b");
      const lv = h("span", "lv");
      put(b, text, cost, lv);
      grid.append(b);
      return { b, cost, lv };
    });
    incBox.append(grid);
    const maniBox = h("div", "sec");
    const bManifold = button("", () => game.manifold(), "gold");
    const manifolds = line(maniBox, "Manifolds", bManifold);
    const maniTags = h("div", "tags");
    const maniTag = h("span", "tag");
    maniTags.append(maniTag);
    maniBox.append(maniTags);
    incBox.append(maniBox);
    each(() => {
      const s = game.s;
      const extended = has(s, 12);
      let any = false;
      setHtml(amount.value, `<b>${fmt(s.incrementy)}</b><span class="faint"> · +${fmt(incrementyRate(s))}/s</span>`);
      setText(multTag, `Tier 2 ×${numText(incrementyMult(s))}`);
      cells.forEach((c, i) => {
        const spec = INCREMENTY_UPGRADES[i];
        const level = s.iups[i];
        const open = incrementyAvailable(s, i);
        any ||= open;
        setShown(c.b, i < 3 || extended);
        setClass(c.b, "bought", !spec.repeat && level > 0);
        setHtml(c.cost, `${INC}${fmt(incrementyCost(s, i))}`);
        setShown(c.lv, !!spec.repeat && level > 0);
        setText(c.lv, String(level));
        setOff(c.b, !open);
      });
      setOff(bMax, !any);
      setShown(maniBox, extended);
      setHtml(manifolds.value, `<b>${s.manifolds}</b>`);
      setText(maniTag, `Dynamic Factor ×${numText(manifoldEffect(s))}`);
      setText(bManifold, `×${numText(manifoldGoal(s))}`);
      setOff(bManifold, !canManifold(s));
    });
  }

  const arenaPage = page("Arena", (s) => s.markupUnlocked || s.boostUnlocked || s.shifts > 0 || s.best.markups > 0);
  {
    const regrow = section(arenaPage, "Regrowth");
    const ladder = h("div", "ladder");
    const rungs = REGROWTH.map((step, i) => {
      const b = button("", () => (i <= game.s.arena.regrowth ? game.pickRegrowth(i) : game.buyRegrowth()));
      b.innerHTML = step.label;
      ladder.append(b);
      return b;
    });
    regrow.box.append(ladder);
    const bRage = button("", () => game.buyRage());
    const bVigor = button("", () => game.buyVigor());
    const rage = line(arenaPage, "Rage", bRage);
    const vigor = line(arenaPage, "Vigor", bVigor);
    const foes = h("div", "sec");
    arenaPage.append(foes);
    const cards = OPPONENTS.map((spec) => {
      const card = h("div", "card foe");
      const title = h("div", "title");
      const state = h("span");
      const pips = h("div", "pips");
      const dots = spec.tiers.map((t) => {
        const dot = h("i", t.perk ? "gem" : "");
        dot.title = t.perk ? PERKS[t.perk].name : "";
        pips.append(dot);
        return dot;
      });
      const next = h("span", "grow");
      const go = button("Duel", () => game.duel(spec.id), "primary");
      go.title = "D";
      const foot = h("div", "row");
      put(foot, next, go);
      const name = h("span");
      name.innerHTML = `<i class="disc ${spec.id}"></i>${spec.name}`;
      put(title, name, state);
      put(card, title, pips, foot);
      foes.append(card);
      return { spec, card, state, dots, next, go };
    });
    const perks = section(arenaPage, "Perks");
    const perkRows = PERK_IDS.map((id: PerkId) => {
      const row = h("div", "perk");
      const text = h("span");
      text.innerHTML = prose(PERKS[id].text);
      put(row, h("b", "", PERKS[id].name), text);
      perks.box.append(row);
      return { id, row };
    });
    each(() => {
      const s = game.s;
      const owned = s.arena.regrowth;
      const pick = Math.min(s.arena.pick, owned);
      const have = laurels(s);
      setHtml(regrow.value, `r(n) = ${REGROWTH[pick].label}`);
      rungs.forEach((b, i) => {
        const step = REGROWTH[i];
        const next = i === owned + 1;
        setShown(b, i <= owned || (next && gateMet(s, step.gate)));
        setClass(b, "owned", i <= owned);
        setClass(b, "picked", i === pick);
        setHtml(b, next ? `${step.label}<small>${LEAF}${step.cost}</small>` : step.label);
        setOff(b, next && have < step.cost);
      });
      const r = s.arena.rage;
      const up = RAGE[r + 1];
      const upOpen = !!up && gateMet(s, up.gate);
      setShown(rage.el, r > 0 || upOpen);
      setText(rage.value, `n₀ = base ${RAGE[r].label}`);
      setShown(bRage, upOpen);
      if (up) setHtml(bRage, `${up.label} · ${LEAF}${up.cost}`);
      setOff(bRage, !up || !upOpen || have < up.cost);
      const v = s.arena.vigor;
      const maxed = v >= VIGOR.max;
      setShown(vigor.el, laurelsEarned(s) > 0 || v > 0);
      setHtml(vigor.value, `${v}/${VIGOR.max}<span class="faint"> · ×${vigorMult(s).toFixed(2)}</span>`);
      setShown(bVigor, !maxed);
      setHtml(bVigor, `×${VIGOR.mult} · ${LEAF}${vigorCost(v)}`);
      setOff(bVigor, maxed || have < vigorCost(v));
      for (const c of cards) {
        const open = gateMet(s, c.spec.gate);
        setShown(c.card, open);
        if (!open) continue;
        const tier = s.arena.tiers[c.spec.id];
        setText(c.state, `${tier}/${c.spec.tiers.length}`);
        c.dots.forEach((d, i) => setClass(d, "won", i < tier));
        const goal = c.spec.tiers[tier];
        setHtml(c.next, goal ? `≥ <span class="label strong">${strengthHtml(goalStrength(goal.goal), 10)}</span> · +${LEAF}${goal.laurels}${goal.perk ? ` · <i class="dot gem"></i>${PERKS[goal.perk].name}` : ""}` : "✓");
        setOff(c.go, game.dueling());
      }
      let any = false;
      for (const p of perkRows) {
        const on = hasPerk(s, p.id);
        any ||= on;
        setShown(p.row, on);
      }
      setShown(perks.box, any);
    });
  }

  const optionsPage = page("", () => true);
  {
    tabButtons[TAB.options].innerHTML = GEAR;
    tabButtons[TAB.options].classList.add("gear");
    tabButtons[TAB.options].setAttribute("aria-label", "Options");
    const bTheme = button("", () => game.toggleTheme(), "toggle");
    bTheme.title = "T";
    line(optionsPage, "Theme", bTheme);
    const toggle = (label: string, key: keyof State["settings"], perk?: PerkId): void => {
      const b = button("", () => ((game.s.settings[key] as boolean) = !game.s.settings[key]), "toggle");
      const row = line(optionsPage, label, b);
      each(() => {
        setText(b, game.s.settings[key] ? "On" : "Off");
        setClass(b, "off", !game.s.settings[key]);
        if (perk) setShown(row.el, hasPerk(game.s, perk));
      });
    };
    toggle("Duel animation", "duelAnimation");
    toggle(PERKS.smartMax.name, "perkSmartMax", "smartMax");
    toggle(PERKS.autoMarkup.name, "perkAutoMarkup", "autoMarkup");
    toggle(PERKS.autoShift.name, "perkAutoShift", "autoShift");
    const save = section(optionsPage, "Save");
    const area = h("textarea");
    area.spellcheck = false;
    const row = h("div", "row");
    const reset = guarded("Hard reset", "danger", "Hard reset", () => game.hardReset());
    put(
      row,
      button("Export", () => {
        area.value = game.exportSave();
        area.select();
      }),
      button("Import", () => game.toast(game.importSave(area.value) ? "✓" : "✗")),
      h("span", "grow"),
      reset.b,
    );
    put(save.box, area, row);
    const keys = section(optionsPage, "Keys");
    const list = h("p", "note keys");
    list.innerHTML =
      "<kbd>Space</kbd> Successor · <kbd>F</kbd> Maximize · <kbd>Enter</kbd> Markup · <kbd>M</kbd> Max All · <kbd>S</kbd> Factor Shift · <kbd>B</kbd> Factor Boost · <kbd>R</kbd> Refund · <kbd>I</kbd> Incrementy · <kbd>D</kbd> Duel · <kbd>Esc</kbd> Skip duel · <kbd>T</kbd> Theme · <kbd>1</kbd>–<kbd>5</kbd> Tabs · <kbd>F3</kbd> Frames";
    keys.box.append(list);
    each(() => setText(bTheme, game.s.settings.dark ? "Dark" : "Light"));
  }

  pages.forEach((p) => panel.append(p));
  const duel = h("div", "duel");
  const who = h("div", "who");
  const count = h("div", "count");
  const verdict = h("div", "verdict");
  duel.hidden = true;
  put(duel, who, count, verdict);
  put(app, hud, actions, panel);
  document.body.append(toasts, duel);
  fold(true);

  return {
    update: () => {
      for (const fn of updaters) fn();
      primed = true;
    },
    toast,
    viewport: () => {
      const top = hud.getBoundingClientRect().bottom;
      const bottom = actions.getBoundingClientRect().top;
      const right = window.innerWidth > 860 && !folded ? panel.getBoundingClientRect().left : window.innerWidth;
      return { x: 0, y: top, w: right, h: Math.max(120, bottom - top) };
    },
    opTarget: () => {
      const r = (opChip.hidden ? hardy : opChip).getBoundingClientRect();
      return { x: r.left + 16, y: r.top + r.height / 2 };
    },
    showTab,
    tabKey: (n: number) => {
      let k = 0;
      for (let i = 0; i < tabButtons.length; i++) if (!tabButtons[i].hidden && ++k === n) return showTab(i);
    },
    press: { boost: pressBoost.press, refund: pressRefund.press },
    holdTargets: { successor: bSucc, maximize: bMax },
    duel: { root: duel, who, count, verdict },
  };
}
