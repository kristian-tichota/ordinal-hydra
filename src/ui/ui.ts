import { CHALLENGES, CORE, OPPONENTS, PERKS, PerkId, RAGE, REGROWTH, UPGRADES, VIGOR } from "../config";
import { canBoost, canComplete, canEnter, canMaximize, upgradeAvailable } from "../game/actions";
import { PERK_IDS, gateMet, gateText, goalStrength, hasPerk, hydraNumber, hydraOrd, laurels, perkSource, vigorCost } from "../game/arena";
import {
  autoCost,
  base,
  boostBulk,
  boostCost,
  boosters,
  canMarkup,
  challengeGoal,
  challengeReward,
  completionSum,
  dynamicValue,
  factorCost,
  factorLevelMult,
  factorMult,
  has,
  inChal,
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
  holdTargets: { successor: HTMLButtonElement; maximize: HTMLButtonElement };
  duel: { root: HTMLElement; who: HTMLElement; count: HTMLElement; verdict: HTMLElement };
}

const fmt = (x: number): string => numText(x, true);
const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? "" : "s"}`;

function duration(sec: number): string {
  if (!Number.isFinite(sec)) return "∞";
  if (sec < 90) return `${Math.ceil(sec)} s`;
  if (sec < 5400) return `${Math.round(sec / 60)} min`;
  if (sec < 172800) return `${(sec / 3600).toFixed(1)} h`;
  return `${(sec / 86400).toFixed(1)} d`;
}

function targetHtml(s: State, cost: number): string {
  if (s.op >= cost) return "ready";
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

  const hud = h("header", "hud");
  const hardy = h("div", "hardy");
  const chips = h("div", "chips");
  const opChip = h("span", "chip");
  const baseChip = h("span", "chip");
  const laurelChip = h("span", "chip laurel");
  const challengeChip = h("span", "chip");
  const metric = h("div", "metric");
  const metricText = h("div");
  const metricBar = h("div", "bar");
  const metricFill = h("i");
  const meter = h("div", "note");
  put(metricBar, metricFill);
  put(metric, metricText, metricBar, meter);
  put(chips, opChip, baseChip, laurelChip, challengeChip);
  put(hud, hardy, chips, metric);

  let cacheKey = "";
  let cacheHtml = "";
  each(() => {
    const s = game.s;
    const b = base(s);
    const key = `${s.ord}|${s.over}|${b}`;
    if (key !== cacheKey) {
      cacheKey = key;
      const psi = psiMode(s);
      const label = psi ? psiHtml(s.ord) : toHtml(hydraOrd(s), 4);
      const number = psi ? "" : ` <span class="eq">= ${strengthHtml(hydraNumber(s))}</span>`;
      cacheHtml = `H<sub>${label}</sub>(${b})${number}`;
    }
    setHtml(hardy, cacheHtml);
    setHtml(opChip, `<i class="dot op"></i>${fmt(s.op)} OP`);
    setText(baseChip, `Base ${b}`);
    setHtml(laurelChip, `<i class="dot laurel"></i>${plural(laurels(s), "Laurel")}`);
    setShown(challengeChip, s.challenge > 0);
    setText(challengeChip, `In Challenge ${s.challenge}`);
    const goal = nextGoal(s);
    const showTarget = !!goal && (s.challenge > 0 ? hasPerk(s, "challengeTarget") : hasPerk(s, "target"));
    const showBar = !!goal && hasPerk(s, "bar");
    const showEta = !!goal && hasPerk(s, "eta");
    setShown(metricText, showTarget || showEta);
    setShown(metricBar, showBar);
    if (goal) {
      const parts: string[] = [];
      const target = targetHtml(s, goal.cost);
      if (showTarget) parts.push(`${goal.name} ${target === "ready" ? "is" : "at"} <span class="label strong">${target}</span>`);
      if (showEta) parts.push(`${showTarget ? "" : `${goal.name} `}in about ${duration(eta(s, goal.cost))}`);
      setHtml(metricText, parts.join(" · "));
      if (showBar) metricFill.style.width = `${(progress(s, goal.cost) * 100).toFixed(1)}%`;
    }
    const metered = hasPerk(s, "markupMeter") && s.op < CORE.overflowOp && s.run.ms > 1000;
    setShown(meter, metered);
    if (metered) setHtml(meter, `Run rate ${fmt(markupGain(s) / (s.run.ms / 1000))} OP/s · best ${fmt(s.run.bestRate)} OP/s`);
  });

  const actions = h("div", "actions");
  const bSucc = button("", () => game.successor(), "big");
  const bMax = button("", () => game.maximize(), "big");
  const bMarkup = button("", () => game.markup(), "big primary");
  bMax.innerHTML = "Maximize <small>Fuse heads, same number · F</small>";
  put(actions, bSucc, bMax, bMarkup);
  each(() => {
    const s = game.s;
    const limited = inChal(s, 6) || s.challenge === 8;
    setHtml(bSucc, `Successor <small>${limited ? `${Math.max(0, Math.round(s.clicksLeft))} clicks left` : "Add one head · Space"}</small>`);
    setOff(bSucc, s.clicksLeft < 0.5);
    setOff(bMax, !canMaximize(s));
    const can = canMarkup(s);
    setOff(bMarkup, !can);
    setHtml(bMarkup, can ? `Markup <small>+${fmt(Math.max(0, s.op >= CORE.overflowOp ? markupGain(s) - s.op : markupGain(s)))} OP · Enter</small>` : `Markup <small>Reach ${CORE.markupNumber.toLocaleString("en-US")}</small>`);
  });

  const panel = h("aside", "panel");
  const tabs = h("nav", "tabs");
  const pages: HTMLElement[] = [];
  const tabButtons: HTMLButtonElement[] = [];
  let current = 0;
  const showTab = (i: number): void => {
    if (tabButtons[i].hidden) return;
    current = i;
    pages.forEach((p, j) => (p.hidden = j !== i));
    tabButtons.forEach((t, j) => t.classList.toggle("on", j === i));
  };
  const page = (name: string, visible: (s: State) => boolean): HTMLElement => {
    const i = pages.length;
    const p = h("section", "page");
    const t = button(name, () => showTab(i));
    pages.push(p);
    tabButtons.push(t);
    tabs.append(t);
    each(() => {
      setShown(t, visible(game.s));
      if (t.hidden && current === i) showTab(pages.length - 2);
    });
    return p;
  };
  put(panel, tabs);

  const row = (parent: HTMLElement, action: HTMLButtonElement): HTMLElement => {
    const line = h("div", "row");
    const text = h("div", "grow");
    put(line, text, action);
    parent.append(line);
    return text;
  };

  const markupPage = page("Markup", (s) => s.markupUnlocked || s.boostUnlocked || s.shifts > 0);
  {
    put(markupPage, h("h3", "", "Tier 1 automation"));
    const bS = button("", () => game.buySucc());
    const tS = row(markupPage, bS);
    const bL = button("", () => game.buyLim());
    const tL = row(markupPage, bL);
    const bAll = button("Max All (M)", () => game.maxAll(), "green");
    const tAll = row(markupPage, bAll);
    put(markupPage, h("h3", "", "Factors"));
    const factorBox = h("div");
    const factorRows: { text: HTMLElement; buy: HTMLButtonElement }[] = [];
    for (let i = 0; i < 7; i++) {
      const buy = button("", () => game.buyFactor(i));
      const text = row(factorBox, buy);
      factorRows.push({ text, buy });
    }
    const factorNote = h("p", "note");
    const dynamicNote = h("p", "note");
    put(markupPage, factorBox, factorNote, dynamicNote, h("h3", "", "Factor Shift"));
    const bShift = button("", () => game.shift(), "gold");
    const tShift = row(markupPage, bShift);
    each(() => {
      const s = game.s;
      const mult = tier1Mult(s);
      const rate = (n: number): string => (n >= CORE.overflowOp ? "∞" : fmt(n * mult));
      setHtml(tS, `<span class="strong">${fmt(s.succAuto)}</span> Successor autoclickers · ${rate(s.succAuto)}/s`);
      setHtml(tL, `<span class="strong">${fmt(s.limAuto)}</span> Maximize autoclickers · ${rate(s.limAuto)}/s`);
      const over = s.op > CORE.overflowOp && !inChal(s, 1);
      const costS = autoCost(s, s.succAuto);
      const costL = autoCost(s, s.limAuto);
      setHtml(bS, over ? "Buy all" : `Buy · ${fmt(costS)} OP`);
      setHtml(bL, over ? "Buy all" : `Buy · ${fmt(costL)} OP`);
      setOff(bS, !over && s.op < costS);
      setOff(bL, !over && s.op < costL);
      setText(tAll, "Buys factors, then autoclickers.");
      for (let i = 0; i < 7; i++) {
        const { text, buy } = factorRows[i];
        const owned = i < s.factors.length;
        setShown(text.parentElement!, owned);
        if (!owned) continue;
        const cost = factorCost(i, s.factors[i]);
        setHtml(text, `Factor ${i + 1} <span class="strong">×${fmt(factorLevelMult(s, i))}</span>`);
        setHtml(buy, Number.isFinite(cost) ? `${fmt(cost)} OP` : "Maxed");
        setOff(buy, s.op < cost || inChal(s, 2));
      }
      const quad = quadrupler(s) > 1 ? ` The Quadrupler multiplies by ${quadrupler(s)}.` : "";
      const vigor = s.arena.vigor > 0 ? ` Vigor multiplies by ${vigorMult(s).toFixed(2)}.` : "";
      setText(factorNote, s.factors.length === 0 ? `A Factor Shift grants the first Factor.${quad}${vigor}` : `Factors multiply Tier 1 by ${numText(factorMult(s))}.${quad}${vigor}`);
      setShown(dynamicNote, s.dynamicUnlocked);
      setText(dynamicNote, `Dynamic Factor ×${dynamicValue(s).toFixed(3)}. It rises by 0.002 per second and resets on Markup.`);
      const cost = shiftCost(s);
      const first = s.shifts === 7;
      setHtml(tShift, first ? (s.boostUnlocked ? "All Factor Shifts are done." : "The eighth shift becomes the first Factor Boost.") : `Shift ${s.shifts + 1}: gain a Factor, base ${base(s)} → ${base(s) - (inChal(s, 4) ? 0 : 1)}. Resets OP and automation.`);
      setHtml(bShift, Number.isFinite(cost) && shiftAllowed(s) ? `${first ? "Boost" : "Shift"} · ${fmt(cost)} OP (S)` : "Unavailable");
      setOff(bShift, s.op < cost || !shiftAllowed(s));
    });
  }

  const boostPage = page("Boosters", (s) => s.boostUnlocked);
  {
    const bBoost = button("", () => game.boost(), "gold");
    const tBoost = row(boostPage, bBoost);
    const bRefund = button("Refund (R)", () => game.refund());
    const tRefund = row(boostPage, bRefund);
    put(boostPage, h("h3", "", "Booster upgrades"));
    const grid = h("div", "grid4");
    const ups = UPGRADES.map((spec, i) => {
      const b = button("", () => game.upgrade(i + 1), "up");
      b.innerHTML = `${spec.text}<b>${spec.locked ? "Not grown yet" : spec.free ? `Need ${spec.cost}` : `${plural(spec.cost, "Booster")}`}</b>`;
      grid.append(b);
      return b;
    });
    put(boostPage, grid, h("p", "note", "The right column does not consume Boosters. A refund returns all spent Boosters and restarts the current Factor Boost."));
    put(boostPage, h("h3", "", "Tier 2 automation"));
    const bAutoMax = button("", () => (game.s.autoMax = !game.s.autoMax));
    const tAutoMax = row(boostPage, bAutoMax);
    const bAutoMarkup = button("", () => (game.s.autoMarkup = !game.s.autoMarkup));
    const tAutoMarkup = row(boostPage, bAutoMarkup);
    each(() => {
      const s = game.s;
      const bulk = boostBulk(s);
      const gain = ((s.boosts + bulk) * (s.boosts + bulk + 1)) / 2 - (s.boosts * (s.boosts + 1)) / 2;
      setHtml(tBoost, `<span class="strong">${boosters(s)}</span> Booster${boosters(s) === 1 ? "" : "s"} (${spentBoosters(s)} spent). Factor Boost ${s.boosts + 1} needs <span class="label strong">${psiHtml(boostCost(s))}</span>.`);
      setHtml(bBoost, s.challenge > 0 ? "In a Challenge" : bulk > 0 ? `Boost · +${gain} (B)` : "Factor Boost (B)");
      setOff(bBoost, !canBoost(s));
      setText(tRefund, "Take back every paid upgrade.");
      setOff(bRefund, spentBoosters(s) === 0);
      UPGRADES.forEach((spec, i) => {
        const owned = has(s, i + 1);
        setClass(ups[i], "bought", owned);
        setClass(ups[i], "locked", !!spec.locked);
        setOff(ups[i], owned || !upgradeAvailable(s, i + 1));
      });
      const speed = tier2Speed(s);
      setShown(tAutoMax.parentElement!, has(s, 2));
      setShown(tAutoMarkup.parentElement!, has(s, 3));
      setHtml(tAutoMax, `Max All autobuyer · ${fmt(speed)}/s`);
      setHtml(tAutoMarkup, `Markup autobuyer · ${fmt(speed)}/s above 1e265 OP`);
      setText(bAutoMax, s.autoMax ? "On" : "Off");
      setText(bAutoMarkup, s.autoMarkup ? "On" : "Off");
    });
  }

  const challengePage = page("Challenges", (s) => has(s, 4));
  {
    const head = h("p", "note");
    const bExit = button("Exit Challenge", () => game.exit());
    const bDone = button("Complete", () => game.complete(), "green");
    const control = h("div", "row");
    put(control, bExit, bDone);
    put(challengePage, head, control);
    const cards = CHALLENGES.map((spec, i) => {
      const card = h("div", "card");
      const title = h("div", "title");
      const name = h("span", "", `Challenge ${i + 1}`);
      const state = h("span");
      const goal = h("p", "note");
      const go = button("Enter", () => game.enter(i + 1));
      put(title, name, state);
      put(card, title, h("p", "note", spec.rule), goal, go);
      challengePage.append(card);
      return { card, state, goal, go, reward: spec.reward };
    });
    each(() => {
      const s = game.s;
      setText(head, `Each Challenge can be completed 3 times. The ${completionSum(s)} completions multiply Tier 1 and Tier 2.`);
      setShown(control, s.challenge > 0);
      setOff(bDone, !canComplete(s));
      cards.forEach((c, i) => {
        const done = s.completions[i];
        setClass(c.card, "active", s.challenge === i + 1);
        setText(c.state, `${done}/3 · ×${challengeReward(s, i).toFixed(2)}`);
        const goal = challengeGoal(s, i + 1);
        setHtml(c.goal, `Goal: ${Number.isFinite(goal) ? `${fmt(goal)} OP` : "done"}. Reward: ${c.reward}.`);
        setOff(c.go, !canEnter(s, i + 1));
      });
    });
  }

  const arenaPage = page("Arena", () => true);
  {
    const intro = h("p", "note", "A copy of the current hydra duels an opponent. The duel counts the blows it withstands. Each new tier pays Laurels once.");
    put(arenaPage, intro, h("h3", "", "Hydra abilities"));
    const regrowText = h("p", "note");
    const ladder = h("div", "ladder");
    const rungs = REGROWTH.map((step, i) => {
      const b = button(step.label, () => (i <= game.s.arena.regrowth ? game.pickRegrowth(i) : game.buyRegrowth()));
      ladder.append(b);
      return b;
    });
    const bRage = button("", () => game.buyRage());
    const bVigor = button("", () => game.buyVigor());
    put(arenaPage, regrowText, ladder);
    const tRage = row(arenaPage, bRage);
    const tVigor = row(arenaPage, bVigor);
    put(arenaPage, h("h3", "", "Opponents"));
    const cards = OPPONENTS.map((spec) => {
      const card = h("div", "card");
      const title = h("div", "title");
      const state = h("span");
      const pips = h("div", "pips");
      const dots = spec.tiers.map((t) => {
        const dot = h("i", t.perk ? "perk" : "");
        dot.title = t.perk ? PERKS[t.perk].name : "";
        pips.append(dot);
        return dot;
      });
      const next = h("p", "note");
      const go = button("Duel", () => game.duel(spec.id), "primary");
      put(title, h("span", "", spec.name), state);
      put(card, title, h("p", "note", spec.style), h("p", "note", spec.math), pips, next, go);
      arenaPage.append(card);
      return { spec, state, dots, next, go };
    });
    put(arenaPage, h("h3", "", "Perks"));
    const perkRows = PERK_IDS.map((id: PerkId) => {
      const line = h("div", "perk");
      const name = h("b", "", PERKS[id].name);
      const text = h("span");
      put(line, name, text);
      arenaPage.append(line);
      return { id, line, text };
    });
    each(() => {
      const s = game.s;
      const owned = s.arena.regrowth;
      const upcoming = REGROWTH[owned + 1];
      const pick = Math.min(s.arena.pick, owned);
      const hint = upcoming ? (gateMet(s, upcoming.gate) ? ` Next rung costs ${plural(upcoming.cost, "Laurel")}.` : ` Next rung needs ${gateText(upcoming.gate)}.`) : "";
      setText(regrowText, `Regrowth: each cut regrows ${REGROWTH[pick].label} copies, where n is the counter.${hint}`);
      rungs.forEach((b, i) => {
        setClass(b, "owned", i <= owned);
        setClass(b, "picked", i === pick);
        setOff(b, i > owned + 1 || (i === owned + 1 && (laurels(s) < REGROWTH[i].cost || !gateMet(s, REGROWTH[i].gate))));
      });
      const rage = RAGE[s.arena.rage + 1];
      setText(tRage, `Rage: the counter starts at base ${RAGE[s.arena.rage].label}.`);
      setText(bRage, !rage ? "Maxed" : gateMet(s, rage.gate) ? `${rage.label} · ${plural(rage.cost, "Laurel")}` : `Needs ${gateText(rage.gate)}`);
      setOff(bRage, !rage || laurels(s) < rage.cost || !gateMet(s, rage.gate));
      const maxed = s.arena.vigor >= VIGOR.max;
      setText(tVigor, `Vigor ${s.arena.vigor}/${VIGOR.max}: Tier 1 and Tier 2 run ×${vigorMult(s).toFixed(2)}.`);
      setText(bVigor, maxed ? "Maxed" : `+5% · ${plural(vigorCost(s.arena.vigor), "Laurel")}`);
      setOff(bVigor, maxed || laurels(s) < vigorCost(s.arena.vigor));
      for (const c of cards) {
        const open = gateMet(s, c.spec.gate);
        const tier = s.arena.tiers[c.spec.id];
        setText(c.state, open ? `Tier ${tier}/${c.spec.tiers.length}` : `Needs ${gateText(c.spec.gate)}`);
        c.dots.forEach((d, i) => setClass(d, "won", i < tier));
        const goal = c.spec.tiers[tier];
        setHtml(c.next, goal ? `Next tier: withstand <span class="label strong">${strengthHtml(goalStrength(goal.goal), 10)}</span> blows · ${plural(goal.laurels, "Laurel")}${goal.perk ? ` · perk ${PERKS[goal.perk].name}` : ""}` : "Every tier is beaten.");
        setOff(c.go, !open || game.dueling());
      }
      for (const p of perkRows) {
        const on = hasPerk(s, p.id);
        setClass(p.line, "on", on);
        setText(p.text, on ? PERKS[p.id].text : `Locked · ${perkSource(p.id)}`);
      }
    });
  }

  const optionsPage = page("Options", () => true);
  {
    const bTheme = button("", () => game.toggleTheme());
    row(optionsPage, bTheme).textContent = "Solarized theme";
    const toggle = (label: string, key: keyof State["settings"], perk?: PerkId): void => {
      const b = button("", () => ((game.s.settings[key] as boolean) = !game.s.settings[key]));
      const text = row(optionsPage, b);
      text.textContent = label;
      each(() => {
        setText(b, game.s.settings[key] ? "On" : "Off");
        if (perk) setShown(text.parentElement!, hasPerk(game.s, perk));
      });
    };
    toggle("Duel animation", "duelAnimation");
    toggle("Perk: maximize on manual Successor", "perkSmartMax", "smartMax");
    toggle("Perk: automatic Markup", "perkAutoMarkup", "autoMarkup");
    toggle("Perk: automatic Factor Shift", "perkAutoShift", "autoShift");
    put(optionsPage, h("h3", "", "Save"));
    const area = h("textarea");
    area.placeholder = "Exported save text";
    const line = h("div", "row");
    put(
      line,
      button("Export", () => {
        area.value = game.exportSave();
        area.select();
      }),
      button("Import", () => game.toast(game.importSave(area.value) ? "Save imported" : "The save text is not valid")),
      button("Hard reset", () => {
        if (confirm("Erase all progress?")) game.hardReset();
      }),
    );
    put(optionsPage, area, line, h("p", "note", "The game saves every 10 seconds and applies offline time on load."));
    put(optionsPage, h("h3", "", "Keys"));
    const keys = h("p", "note");
    keys.innerHTML =
      "<kbd>Space</kbd> Successor · <kbd>F</kbd> Maximize · <kbd>Enter</kbd> Markup · <kbd>M</kbd> Max All · <kbd>S</kbd> Factor Shift · <kbd>B</kbd> Factor Boost · <kbd>R</kbd> Refund · <kbd>D</kbd> Duel again · <kbd>T</kbd> Theme · <kbd>1</kbd>–<kbd>5</kbd> Tabs · <kbd>F3</kbd> Frame graph";
    optionsPage.append(keys);
    each(() => setText(bTheme, game.s.settings.dark ? "Dark" : "Light"));
  }

  pages.forEach((p) => panel.append(p));
  const toasts = h("div", "toasts");
  const duel = h("div", "duel");
  const who = h("div", "who");
  const count = h("div", "count");
  const verdict = h("div", "verdict");
  duel.hidden = true;
  put(duel, who, count, verdict);
  put(app, hud, actions, panel);
  document.body.append(toasts, duel);
  showTab(3);

  return {
    update: () => {
      for (const fn of updaters) fn();
    },
    toast: (text: string) => {
      const t = h("div", "toast", text);
      toasts.append(t);
      while (toasts.childElementCount > 4) toasts.firstElementChild!.remove();
      setTimeout(() => t.remove(), 4000);
    },
    viewport: () => {
      const top = hud.getBoundingClientRect().bottom;
      const bottom = actions.getBoundingClientRect().top;
      const right = window.innerWidth > 860 ? panel.getBoundingClientRect().left : window.innerWidth;
      return { x: 0, y: top, w: right, h: Math.max(120, bottom - top) };
    },
    opTarget: () => {
      const r = opChip.getBoundingClientRect();
      return { x: r.left + 16, y: r.top + r.height / 2 };
    },
    showTab,
    holdTargets: { successor: bSucc, maximize: bMax },
    duel: { root: duel, who, count, verdict },
  };
}
