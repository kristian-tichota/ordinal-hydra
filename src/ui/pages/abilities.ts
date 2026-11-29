import { ASPECTS, BROOD, GIFT, type Gate, LAWS, REFUND_REST_MS, STEADY } from "../../config";
import { activeGiftMode, gateMet, laurels, ownsRung, pickedGift, pickedRung, wornMask } from "../../game/arena";
import type { State } from "../../game/state";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtml, setOff, setShown, setTextOf } from "../dom";
import { emblemSvg, laurelCost } from "../format";
import { faint, line, section, setPicked, setToggle, toggle } from "../kit";

export const REFUND_SEC = Math.round(REFUND_REST_MS / 1000);

const refundTitle = (name: string, cost: number): string => `Refund ${name} (+${cost} Laurel${cost === 1 ? "" : "s"}, ${REFUND_SEC} s rest)`;

export function setTitle(el: HTMLElement, text: string): void {
  if (el.title !== text) el.title = text;
}

export function gateShort(g?: Gate): string {
  if (g?.psi) return "ψ";
  if (g?.boosts) return `Boost ${g.boosts}`;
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
  if (val === 0) return "Start counter = base";
  return brood ? `Start counter = base; +${val} root heads` : `Start counter = base + ${val}`;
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

/** Appends one pill per step to a row; an owned pill picks its step and the next pill buys it. */
function pills(row: HTMLElement, steps: readonly { label: string; cost: number; gate: Gate }[], act: (i: number) => void): Pill[] {
  return steps.map((step, i) => {
    const b = button("", () => act(i));
    b.setAttribute("aria-pressed", "false");
    row.append(b);
    return { b, i, plain: step.label, priced: `${step.label}<small>${laurelCost(step.cost)}</small>`, gated: `${step.label}<small>· ${gateShort(step.gate)}</small>` };
  });
}

/** Shows the owned steps and the next one: priced, or named by its gate while that is unmet. */
function setPills(list: readonly Pill[], steps: readonly { cost: number; gate: Gate }[], s: State, rank: number, pick: number, have: number, open: boolean): void {
  for (const { b, i, plain, priced, gated } of list) {
    const owned = i <= rank;
    const next = i === rank + 1;
    const shut = next && !gateMet(s, steps[i].gate);
    setShown(b, owned || next);
    setClass(b, "owned", owned);
    setPicked(b, i === pick);
    setHtml(b, shut ? gated : next ? priced : plain);
    setTitle(b, shut ? gateFull(steps[i].gate) : "");
    setOff(b, !open || shut || (next && have < steps[i].cost));
  }
}

function refundButton(act: () => void): HTMLButtonElement {
  const b = button("−", act, "small");
  b.setAttribute("aria-label", "Refund");
  return b;
}

/** Builds the Regrowth, Gift, and Aspects sections; returns their update. */
export function abilities(game: Game, root: HTMLElement): (s: State, open: boolean) => void {
  const regrowth = section(root, "Regrowth");
  const steadyRow = regrowth.box.appendChild(h("div", "picks"));
  const steady = pills(steadyRow, STEADY, (i) => (ownsRung(game.s, i) ? game.pickRegrowth(i) : game.buySteady()));
  const steadyBack = steadyRow.appendChild(refundButton(() => game.refundAbility("steady")));
  const laws = LAWS.map((spec, i) => {
    const idx = STEADY.length + i;
    const row = regrowth.box.appendChild(h("div", "picks"));
    const b = button("", () => (ownsRung(game.s, idx) ? game.pickRegrowth(idx) : game.buyLaw(i)));
    b.setAttribute("aria-pressed", "false");
    const back = refundButton(() => game.refundAbility("law", i));
    back.title = refundTitle(spec.label, spec.cost);
    put(row, b, back);
    return { spec, i, idx, b, back, row, priced: `${spec.label}<small>${laurelCost(spec.cost)}</small>` };
  });

  const gift = section(root, "Gift");
  const giftRow = gift.box.appendChild(h("div", "picks"));
  const gifts = pills(giftRow, GIFT, (i) => (i <= game.s.arena.gift ? game.pickGift(i) : game.buyGift()));
  const giftBack = giftRow.appendChild(refundButton(() => game.refundAbility("gift")));
  const broodSw = toggle(() => {
    if (!game.s.arena.brood) game.buyBrood();
    else game.pickGiftMode(activeGiftMode(game.s) === "brood" ? "rage" : "brood");
  });
  const broodBack = refundButton(() => game.refundAbility("brood"));
  broodBack.title = refundTitle(BROOD.name, BROOD.cost);
  const broodRow = faint(line(gift.box, BROOD.name, broodBack, broodSw));
  broodRow.value.textContent = BROOD.text;
  broodRow.value.classList.add("hint");
  const broodPriced = laurelCost(BROOD.cost);

  const aspectBox = section(root, "Aspects");
  const aspects = ASPECTS.map((spec, i) => {
    const sw = toggle(() => game.useAspect(i));
    const back = refundButton(() => game.refundAbility("aspect", i));
    back.title = refundTitle(spec.name, spec.cost);
    const row = faint(line(aspectBox.box, spec.name, back, sw));
    row.value.textContent = spec.text;
    row.value.classList.add("hint");
    row.label.insertAdjacentHTML("afterbegin", emblemSvg(spec.glyph, "g charm"));
    return { spec, i, sw, back, row, priced: laurelCost(spec.cost) };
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
    for (const { spec, i, idx, b, back, row, priced } of laws) {
      const owned = s.arena.laws[i];
      const shown = owned || gateMet(s, spec.gate);
      setShown(row, shown);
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
      setTitle(giftBack, refundTitle(`Gift ${GIFT[ownedRank].label}`, GIFT[ownedRank].cost));
      setOff(giftBack, !open);
    }
    setShown(broodRow.el, broodOpen);
    if (broodOpen) {
      setShown(broodBack, s.arena.brood);
      setOff(broodBack, !open);
      setAction(broodSw, s.arena.brood, activeGiftMode(s) === "brood", broodPriced, have >= BROOD.cost, open);
    }
  };

  const updateAspects = (s: State, have: number, open: boolean): void => {
    let any = false;
    const worn = wornMask(s);
    for (const { spec, i, sw, back, row, priced } of aspects) {
      const owned = s.arena.aspects[i];
      const shown = owned || gateMet(s, spec.gate);
      any ||= shown;
      setShown(row.el, shown);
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
