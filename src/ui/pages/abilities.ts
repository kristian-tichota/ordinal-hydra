import { ASPECTS, BROOD, GIFT, type Gate, LAWS, type Lesson, OPPONENTS, type OpponentSpec, STEADY } from "../../config";
import { activeGiftMode, gateMet, laurels, ownsRung, pickedGift, pickedRung, wornMask } from "../../game/arena";
import type { State } from "../../game/state";
import type { Game } from "../contract";
import { button, h, put, setClass, setDescription, setHtml, setOff, setShown, setTextOf, setTitle } from "../dom";
import { ICON, emblemSvg, laurelCost, prizeText, prose } from "../format";
import { texHtml } from "../tex";
import { section, setPicked, setToggle, toggle } from "../kit";

/** Creates a rule note with its math typeset. */
const noteOf = (text: string): HTMLElement => {
  const el = h("div", "note");
  el.innerHTML = prose(text);
  return el;
};


const refundTitle = (name: string, cost: number): string => `Remove ${name} to recover ${prizeText("laurels", cost)}.`;

function setupText(name: string, l: Lesson): string {
  const parts: string[] = [];
  if (l.brood) parts.push(`+${l.brood} root heads`);
  if (l.regrowth.kind === "const") parts.push(`regrowth ${l.regrowth.c}`);
  parts.push(`start counter ${l.start}`);
  return `${name}: ${parts.join(", ")}`;
}

export interface DemoDeck {
  button(name: string, lesson: Lesson, foe: OpponentSpec, note: string | (() => string)): HTMLButtonElement;
  sync(): void;
}

/** Tracks lesson playback buttons across the Arena tab so only the running one stays lit. */
export function createDemos(game: Game): DemoDeck {
  let on: HTMLButtonElement | null = null;
  const all: HTMLButtonElement[] = [];
  return {
    button(name, lesson, foe, note) {
      const who = setupText(name, lesson);
      const play = button(
        "",
        () => {
          const text = typeof note === "function" ? note() : note;
          game.lesson(foe.id, foe.rules, lesson, who, text);
          if (!game.teaching()) return;
          on?.classList.remove("on");
          on = play;
          play.classList.add("on");
        },
        "small demo",
      );
      play.innerHTML = ICON.play;
      setTitle(play, "Play a sample duel without affecting prizes or cooldowns.");
      play.setAttribute("aria-label", `Watch demo: ${name}`);
      play.dataset["lesson"] = name;
      all.push(play);
      return play;
    },
    sync() {
      const busy = game.dueling() && !game.teaching();
      if (on && !game.teaching()) {
        on.classList.remove("on");
        on = null;
      }
      for (const b of all) setOff(b, busy);
    },
  };
}

export function gateShort(g?: Gate): string {
  if (g?.psi) return texHtml("ψ");
  if (g?.boosts) return `Factor Boost ${g.boosts}`;
  if (g?.shifts) return `Shift ${g.shifts}`;
  if (g?.markups) return "Markup";
  return "Locked";
}

export function gateFull(g?: Gate): string {
  if (g?.psi) return "Requires ψ scale";
  if (g?.boosts) return `Requires Factor Boost ${g.boosts}`;
  if (g?.shifts) return `Requires Factor Shift ${g.shifts}`;
  if (g?.markups) return "Requires Markup";
  return "";
}

function giftText(key: number): string {
  const brood = key >= 100;
  const val = GIFT[key % 100].value;
  if (val === 0) return "base";
  return brood ? `base, +${val} root heads` : `base + ${val}`;
}

function setAction(sw: HTMLButtonElement, owned: boolean, active: boolean, priced: string, canBuy: boolean, open: boolean): void {
  if (owned) {
    setClass(sw, "toggle", true);
    setToggle(sw, active);
    setOff(sw, !open);
  } else {
    setClass(sw, "toggle", false);
    if (sw.hasAttribute("aria-pressed")) sw.removeAttribute("aria-pressed");
    setHtml(sw, priced);
    setOff(sw, !canBuy || !open);
  }
}

interface Pill {
  b: HTMLButtonElement;
  i: number;
  plain: string;
  priced: string;
  gated: string;
}

/** Appends one pill per step; an owned pill picks its step, the next buys it. */
function pills(row: HTMLElement, steps: readonly { label: string; cost: number; gate: Gate }[], act: (i: number) => void): Pill[] {
  return steps.map((step, i) => {
    const b = button("", () => act(i));
    b.setAttribute("aria-pressed", "false");
    row.append(b);
    return { b, i, plain: step.label, priced: `${step.label}<small>${laurelCost(step.cost)}</small>`, gated: `${step.label}<small>· ${gateShort(step.gate)}</small>` };
  });
}

/** Shows the owned steps and the next one, priced or named by its gate. */
function setPills(list: readonly Pill[], steps: readonly { cost: number; gate: Gate }[], s: State, rank: number, pick: number, have: number, open: boolean): void {
  for (const { b, i, plain, priced, gated } of list) {
    const owned = i <= rank;
    const next = i === rank + 1;
    const shut = next && !gateMet(s, steps[i].gate);
    setShown(b, owned || next);
    setClass(b, "owned", owned);
    setPicked(b, i === pick);
    setHtml(b, shut ? gated : next ? priced : plain);
    setDescription(b, shut ? gateFull(steps[i].gate) : "");
    setOff(b, !open || shut || (next && have < steps[i].cost));
  }
}

function refundButton(act: () => void): HTMLButtonElement {
  const b = button("−", act, "small unbuy");
  b.setAttribute("aria-label", "Refund");
  return b;
}

/** Builds the Regrowth, Start counter, and Modifier sections; returns their update. */
export function abilities(game: Game, root: HTMLElement, demos: DemoDeck): (s: State, open: boolean) => void {
  const plain = OPPONENTS[0];
  const regrowth = section(root, "Regrowth per cut", undefined, "Only deeper cuts make copies of the trimmed branch. Modifiers and opponent rules apply after the copy count is set.");
  const steadyRow = regrowth.box.appendChild(h("div", "picks"));
  const steady = pills(steadyRow, STEADY, (i) => (ownsRung(game.s, i) ? game.pickRegrowth(i) : game.buySteady()));
  const steadyBack = steadyRow.appendChild(refundButton(() => game.refundAbility("steady")));
  const laws = LAWS.map((spec, i) => {
    const idx = STEADY.length + i;
    const b = button("", () => (ownsRung(game.s, idx) ? game.pickRegrowth(idx) : game.buyLaw(i)));
    b.setAttribute("aria-pressed", "false");
    if (spec.tip) setTitle(b, spec.tip);
    const back = refundButton(() => game.refundAbility("law", i));
    setTitle(back, refundTitle(`Regrowth ${spec.label}`, spec.cost));
    const play = demos.button(`Regrowth ${spec.label}`, spec.lesson!, plain, "");
    const group = steadyRow.appendChild(put(h("span", "law-pick"), b, play, back));
    return { spec, i, idx, group, b, back, priced: `${spec.label}<small>${laurelCost(spec.cost)}</small>` };
  });

  const gift = section(root, "Start counter", undefined, "If a duel trims the hydra, the bonus applies to the base shown beside the size limit.");
  const giftRow = gift.box.appendChild(h("div", "picks"));
  const gifts = pills(giftRow, GIFT, (i) => (i <= game.s.arena.gift ? game.pickGift(i) : game.buyGift()));
  const giftBack = giftRow.appendChild(refundButton(() => game.refundAbility("gift")));
  const broodSw = toggle(() => {
    if (!game.s.arena.brood) game.buyBrood();
    else game.pickGiftMode(activeGiftMode(game.s) === "brood" ? "rage" : "brood");
  });
  const broodBack = refundButton(() => game.refundAbility("brood"));
  setTitle(broodSw, "The counter starts at the duel base. Cutting the extra heads raises it during the duel.");
  setTitle(broodBack, refundTitle(BROOD.name, BROOD.cost));
  const broodPlay = demos.button(BROOD.name, BROOD.lesson, plain, BROOD.text);
  const broodRow = put(h("div", "row stack"), put(h("div", "grow"), put(h("div", "stack-head"), h("span", "name", BROOD.name)), noteOf(BROOD.text)), broodPlay, broodBack, broodSw);
  gift.box.append(broodRow);
  const broodPriced = laurelCost(BROOD.cost);

  const aspectBox = section(root, "Modifier (one active)", undefined, "Select the active modifier again to turn it off without a refund.");
  const aspects = ASPECTS.map((spec, i) => {
    const sw = toggle(() => game.useAspect(i));
    const back = refundButton(() => game.refundAbility("aspect", i));
    setTitle(back, refundTitle(spec.name, spec.cost));
    const play = demos.button(spec.name, spec.lesson, plain, spec.text);
    const title = h("span", "name", spec.name);
    title.insertAdjacentHTML("afterbegin", emblemSvg(spec.glyph, "g charm"));
    const el = put(h("div", "row stack"), put(h("div", "grow"), put(h("div", "stack-head"), title), noteOf(spec.text)), play, back, sw);
    aspectBox.box.append(el);
    return { spec, i, sw, back, el, priced: laurelCost(spec.cost) };
  });

  const updateSteady = (s: State, have: number, pick: number, open: boolean): void => {
    const ownedRank = s.arena.steady;
    setPills(steady, STEADY, s, ownedRank, pick, have, open);
    setShown(steadyBack, ownedRank > 0);
    if (ownedRank > 0) {
      setTitle(steadyBack, refundTitle(`Regrowth ${STEADY[ownedRank].label}`, STEADY[ownedRank].cost));
      setOff(steadyBack, !open);
    }
  };

  const updateLaws = (s: State, have: number, pick: number, open: boolean): void => {
    for (const { spec, i, idx, group, b, back, priced } of laws) {
      const owned = s.arena.laws[i];
      const shown = owned || gateMet(s, spec.gate);
      setShown(group, shown);
      if (!shown) continue;
      setShown(back, owned);
      setOff(back, !open);
      setClass(b, "owned", owned);
      setPicked(b, pick === idx);
      setHtml(b, owned ? spec.label : priced);
      setOff(b, !open || (!owned && have < spec.cost));
    }
  };

  const updateGift = (s: State, have: number, open: boolean): void => {
    const ownedRank = s.arena.gift;
    const pick = pickedGift(s);
    const nextRank = GIFT[ownedRank + 1];
    const broodOpen = s.arena.brood || gateMet(s, BROOD.gate);
    const any = ownedRank > 0 || broodOpen || (!!nextRank && gateMet(s, nextRank.gate));
    setShown(gift.box, any);
    if (!any) return;
    setTextOf(gift.value, (activeGiftMode(s) === "brood" ? 100 : 0) + pick, giftText);
    setPills(gifts, GIFT, s, ownedRank, pick, have, open);
    setShown(giftBack, ownedRank > 0);
    if (ownedRank > 0) {
      setTitle(giftBack, refundTitle(`Start counter ${GIFT[ownedRank].label}`, GIFT[ownedRank].cost));
      setOff(giftBack, !open);
    }
    setShown(broodRow, broodOpen);
    if (broodOpen) {
      setShown(broodBack, s.arena.brood);
      setOff(broodBack, !open);
      setAction(broodSw, s.arena.brood, activeGiftMode(s) === "brood", broodPriced, have >= BROOD.cost, open);
    }
  };

  const updateAspects = (s: State, have: number, open: boolean): void => {
    let any = false;
    const worn = wornMask(s);
    for (const { spec, i, sw, back, el, priced } of aspects) {
      const owned = s.arena.aspects[i];
      const shown = owned || gateMet(s, spec.gate);
      any ||= shown;
      setShown(el, shown);
      if (!shown) continue;
      setShown(back, owned);
      setOff(back, !open);
      setAction(sw, owned, (worn & (1 << i)) !== 0, priced, have >= spec.cost, open);
    }
    setShown(aspectBox.box, any);
  };

  return (s, open) => {
    const have = laurels(s);
    const pick = pickedRung(s);
    updateSteady(s, have, pick, open);
    updateLaws(s, have, pick, open);
    updateGift(s, have, open);
    updateAspects(s, have, open);
  };
}
