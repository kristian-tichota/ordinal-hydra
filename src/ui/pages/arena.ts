import { ASPECTS, BROOD, GIFT, LAWS, OPPONENTS, PERKS, PSI_NOTE, REGROWTH, STEADY, type Style, type TierSpec } from "../../config";
import { PERK_IDS, activeGiftMode, arenaOpen, duelStart, earnedPerk, gateMet, goalStrength, laurels, opponent, ownsRung, pickedGift, pickedRung, regrowthLabel, restLeft, startCount, superOpen, wornMask } from "../../game/arena";
import type { State } from "../../game/state";
import { effRegrowth, strengthHtml } from "../../math/battle";
import { numText } from "../../math/magnitude";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtml, setHtmlOf, setOff, setShown, setTextOf } from "../dom";
import { ICON, appleCost, emblemSvg, laurelCost } from "../format";
import { hint } from "../keys";
import { type View, faint, line, section, setPicked, setToggle, toggle } from "../kit";
import { tabbedPage } from "../subtabs";
import { type Page, TAB, type Tabs } from "../tabs";

const regrowthHtml = (pick: number): string => `r = ${REGROWTH[pick].label}`;
const restText = (sec: number): string => (sec <= 0 ? "Duel" : sec < 60 ? `${sec} s` : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`);
const shift = (from: string, to: string): string => (from === to ? `= ${to}` : `= ${from} <b class="drop">→ ${to}</b>`);

function giftText(key: number): string {
  const brood = key >= 100;
  const val = GIFT[key % 100].value;
  if (val === 0) return "n₀ = base";
  return brood ? `n₀ = base · +${val} heads` : `n₀ = base + ${val}`;
}

function regrowthShift(d: ReturnType<typeof duelStart>): string {
  const label = regrowthLabel(d.regrowth);
  if (d.divisor <= 1 && !d.pulse) return `= ${label}`;
  if (d.regrowth.kind !== "const") return `= ${label} <b class="drop">↓</b>`;
  return shift(label, numText(effRegrowth(d.regrowth.c, d.divisor, d.pulse)));
}

function startHtml(s: State, style: Style): string {
  const d = duelStart(s, style);
  const head = d.brood > 0 && !d.aspects.includes("spire") ? ` · +${d.brood} heads` : "";
  return `r ${regrowthShift(d)} · n₀ ${shift(numText(startCount(s)), numText(d.n0))}${head}`;
}

const PSI_KEY = 1000;

const wornNames = (mask: number): string =>
  ASPECTS.filter((_, i) => mask & (1 << i))
    .map((a) => a.name)
    .join(" · ");

function tierHtml(ladder: readonly TierSpec[], tier: number): string {
  const goal = ladder[tier];
  if (!goal) return "✓";
  const perk = goal.perk ? ` · ${ICON.perk}${PERKS[goal.perk].name}` : "";
  const laurel = goal.laurels > 0 ? ` · +${laurelCost(goal.laurels)}` : "";
  const apple = goal.apples > 0 ? ` · +${appleCost(goal.apples)}` : "";
  const allies = (goal.allies ?? []).map((id) => `<i class="tok ally" title="${opponent(id).name}">${emblemSvg(opponent(id).glyph, "")}</i>`).join("");
  return `${allies}≥ <span class="label strong">${strengthHtml(goalStrength(goal.goal))}</span>${laurel}${apple}${perk}`;
}

interface Pill {
  b: HTMLButtonElement;
  i: number;
  plain: string;
  priced: string;
}

function refundButton(act: () => void): HTMLButtonElement {
  const b = button("−", act, "small");
  b.title = "Refund";
  b.setAttribute("aria-label", "Refund");
  return b;
}

function duelsView(game: Game): View {
  const root = h("div");

  const regrowth = section(root, "Regrowth");
  const steadyRow = regrowth.box.appendChild(h("div", "picks"));
  const steady: Pill[] = STEADY.map((step, i) => {
    const b = button("", () => (ownsRung(game.s, i) ? game.pickRegrowth(i) : game.buySteady()));
    b.innerHTML = step.label;
    b.setAttribute("aria-pressed", "false");
    steadyRow.append(b);
    return { b, i, plain: step.label, priced: `${step.label}<small>${laurelCost(step.cost)}</small>` };
  });
  const steadyBack = steadyRow.appendChild(refundButton(() => game.refundAbility("steady")));
  const laws = LAWS.map((spec, i) => {
    const idx = STEADY.length + i;
    const sw = toggle(() => {
      if (!ownsRung(game.s, idx)) game.buyLaw(i);
      else game.pickRegrowth(pickedRung(game.s) === idx ? game.s.arena.steady : idx);
    });
    const back = refundButton(() => game.refundAbility("law", i));
    const row = faint(line(regrowth.box, `r = ${spec.label}`, back, sw));
    row.value.textContent = spec.text ?? "";
    row.value.classList.add("hint");
    return { spec, i, idx, sw, back, row, priced: laurelCost(spec.cost) };
  });

  const gift = section(root, "Gift");
  const giftRow = gift.box.appendChild(h("div", "picks"));
  const gifts: Pill[] = GIFT.map((step, i) => {
    const b = button("", () => (i <= game.s.arena.gift ? game.pickGift(i) : game.buyGift()));
    b.textContent = step.label;
    b.setAttribute("aria-pressed", "false");
    giftRow.append(b);
    return { b, i, plain: step.label, priced: `${step.label}<small>${laurelCost(step.cost)}</small>` };
  });
  const giftBack = giftRow.appendChild(refundButton(() => game.refundAbility("gift")));
  const broodSw = toggle(() => {
    if (!game.s.arena.brood) game.buyBrood();
    else game.pickGiftMode(activeGiftMode(game.s) === "brood" ? "rage" : "brood");
  });
  const broodBack = refundButton(() => game.refundAbility("brood"));
  const broodRow = faint(line(gift.box, BROOD.name, broodBack, broodSw));
  broodRow.value.textContent = BROOD.text;
  broodRow.value.classList.add("hint");
  const broodPriced = laurelCost(BROOD.cost);

  const aspectBox = section(root, "Aspects");
  const aspects = ASPECTS.map((spec, i) => {
    const sw = toggle(() => game.useAspect(i));
    const back = refundButton(() => game.refundAbility("aspect", i));
    const row = faint(line(aspectBox.box, spec.name, back, sw));
    row.value.textContent = spec.text;
    row.value.classList.add("hint");
    row.label.insertAdjacentHTML("afterbegin", emblemSvg(spec.glyph, "g charm"));
    return { spec, i, sw, back, row, priced: laurelCost(spec.cost) };
  });

  const foes = h("div", "sec");
  root.append(foes);
  const psiNote = h("p", "faint note", PSI_NOTE);
  foes.append(psiNote);
  const cards = OPPONENTS.map((spec) => {
    const el = foes.appendChild(h("div", "foe-row"));
    const name = h("span", "name");
    name.innerHTML = `<i class="tok">${emblemSvg(spec.glyph, "")}</i>${spec.name}`;
    const record = h("span", "record");
    const next = h("span", "next");
    const duel = button("Duel", () => game.duel(spec.id), "primary", hint("duel"));
    duel.dataset["mood"] = "fight";
    const start = h("span");
    const about = put(h("div", "about"), h("span", "", spec.text), start);
    put(el, name, record, next, duel, about);
    const recordText = (key: number): string => `${key % PSI_KEY}/${spec.tiers.length}${key >= PSI_KEY ? ` · ψ ${Math.floor(key / PSI_KEY) - 1}/${spec.psiTiers.length}` : ""}`;
    const nextHtml = (key: number): string => (key < PSI_KEY ? tierHtml(spec.tiers, key) : tierHtml(spec.psiTiers, key - PSI_KEY));
    return { spec, el, record, start, next, duel, recordText, nextHtml, shownPsi: -1 };
  });

  const perks = section(root, "Perks");
  const perkGrid = perks.box.appendChild(h("div", "perks"));
  const perkRows = PERK_IDS.map((id) => {
    const sw = button(PERKS[id].name, () => game.togglePerk(id), "", PERKS[id].text);
    sw.setAttribute("aria-pressed", "false");
    perkGrid.append(sw);
    return { id, sw };
  });

  const updateSteady = (s: State, have: number, pick: number): void => {
    for (const { b, i, plain, priced } of steady) {
      const owned = i <= s.arena.steady;
      const next = i === s.arena.steady + 1;
      const shown = owned || (next && gateMet(s, STEADY[i].gate));
      setShown(b, shown);
      setClass(b, "owned", owned);
      setPicked(b, i === pick);
      setHtml(b, next ? priced : plain);
      setOff(b, next && have < STEADY[i].cost);
    }
    setShown(steadyBack, s.arena.steady > 0);
  };

  const updateLaws = (s: State, have: number, pick: number): void => {
    for (const { spec, i, idx, sw, back, row, priced } of laws) {
      const owned = s.arena.laws[i];
      const open = owned || gateMet(s, spec.gate);
      setShown(row.el, open);
      if (!open) continue;
      setShown(back, owned);
      if (owned) setToggle(sw, pick === idx);
      else setHtml(sw, priced);
      setOff(sw, !owned && have < spec.cost);
    }
  };

  const updateGift = (s: State, have: number): void => {
    const ownedRank = s.arena.gift;
    const pick = pickedGift(s);
    const nextRank = GIFT[ownedRank + 1];
    const nextOpen = !!nextRank && gateMet(s, nextRank.gate);
    const broodOpen = s.arena.brood || gateMet(s, BROOD.gate);
    const showBox = ownedRank > 0 || nextOpen || broodOpen;
    setShown(gift.box, showBox);
    if (!showBox) return;
    setTextOf(gift.value, (activeGiftMode(s) === "brood" ? 100 : 0) + pick, giftText);
    for (const { b, i, plain, priced } of gifts) {
      const owned = i <= ownedRank;
      const next = i === ownedRank + 1;
      const shown = owned || (next && nextOpen);
      setShown(b, shown);
      setClass(b, "owned", owned);
      setPicked(b, i === pick);
      setHtml(b, next ? priced : plain);
      setOff(b, next && have < GIFT[i].cost);
    }
    setShown(giftBack, ownedRank > 0);
    setShown(broodRow.el, broodOpen);
    if (broodOpen) {
      setShown(broodBack, s.arena.brood);
      if (s.arena.brood) setToggle(broodSw, activeGiftMode(s) === "brood");
      else setHtml(broodSw, broodPriced);
      setOff(broodSw, !s.arena.brood && have < BROOD.cost);
    }
  };

  const updateAspects = (s: State, have: number): void => {
    let any = false;
    const worn = wornMask(s);
    for (const { spec, i, sw, back, row, priced } of aspects) {
      const owned = s.arena.aspects[i];
      const open = owned || gateMet(s, spec.gate);
      any ||= open;
      setShown(row.el, open);
      if (!open) continue;
      setShown(back, owned);
      if (owned) setToggle(sw, (worn & (1 << i)) !== 0);
      else setHtml(sw, priced);
      setOff(sw, !owned && have < spec.cost);
    }
    setShown(aspectBox.box, any);
    if (any) setTextOf(aspectBox.value, worn, wornNames);
  };

  const updateFoes = (s: State): void => {
    const dueling = game.dueling();
    const psi = superOpen(s);
    setShown(psiNote, psi);
    for (const card of cards) {
      const { spec, el, record, start, next, duel, recordText, nextHtml } = card;
      const open = gateMet(s, spec.gate);
      setShown(el, open);
      if (!open) continue;
      setHtml(start, startHtml(s, spec.id));
      const tier = s.arena.tiers[spec.id];
      const psiTier = s.arena.psiTiers[spec.id];
      const rest = Math.ceil(restLeft(s, spec.id as Style) / 1000);
      if (card.shownPsi !== Number(psi)) {
        card.shownPsi = Number(psi);
        setClass(el, "super", psi);
      }
      setTextOf(record, psi ? (psiTier + 1) * PSI_KEY + tier : tier, recordText);
      setHtmlOf(next, psi && tier >= spec.tiers.length ? PSI_KEY + psiTier : tier, nextHtml);
      setTextOf(duel, rest, restText);
      setOff(duel, dueling || rest > 0 || !arenaOpen(s));
    }
  };

  const updatePerks = (s: State): void => {
    let any = false;
    for (const { id, sw } of perkRows) {
      const earned = earnedPerk(s, id);
      any ||= earned;
      setShown(sw, earned);
      if (earned) setPicked(sw, s.settings.perks[id]);
    }
    setShown(perks.box, any);
  };

  return {
    root,
    update: (s) => {
      const have = laurels(s);
      const pick = pickedRung(s);
      setHtmlOf(regrowth.value, pick, regrowthHtml);
      updateSteady(s, have, pick);
      updateLaws(s, have, pick);
      updateGift(s, have);
      updateAspects(s, have);
      updateFoes(s);
      updatePerks(s);
    },
  };
}

/** Creates the Arena tab: duels. */
export function arenaPage(game: Game, tabs: Tabs): Page {
  return tabbedPage(tabs, TAB.arena, [
    { name: "Duels", view: duelsView(game) },
  ]);
}
