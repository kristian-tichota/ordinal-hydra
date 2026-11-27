import { ASPECTS, BROOD, CLASSES, DUEL_RULE, GIFT, type Gate, LAWS, OPPONENTS, type OpponentSpec, PERKS, REFUND_REST_MS, REGROWTH, type RuleId, STEADY, type Style, type TierSpec } from "../../config";
import { PERK_IDS, activeGiftMode, arenaOpen, duelClass, duelStart, earnedPerk, gateMet, laurels, laurelsEarned, laurelsSpent, opponent, ownsRung, pickedGift, pickedRung, regrowthLabel, restLeft, startCount, tierOpen, wornMask } from "../../game/arena";
import type { State } from "../../game/state";
import { effRegrowth } from "../../math/battle";
import { numText } from "../../math/magnitude";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtml, setHtmlOf, setOff, setShown, setTextOf } from "../dom";
import { ICON, appleCost, emblemSvg, goalHtml, laurelCost, prose } from "../format";
import { hint } from "../keys";
import { type View, faint, glyphed, line, section, setPicked, setToggle, toggle } from "../kit";
import { tabbedPage } from "../subtabs";
import { type Page, TAB, type Tabs } from "../tabs";

const TOTAL_TIERS = OPPONENTS.reduce((sum, o) => sum + o.tiers.length, 0);
const REFUND_SEC = Math.round(REFUND_REST_MS / 1000);
const BOLT = `<i class="bolt">${emblemSvg("bolt", "")}</i>`;

const regrowthHtml = (pick: number): string => `r = ${REGROWTH[pick].label}`;
const restText = (sec: number): string => (sec < 60 ? `${sec} s` : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`);
const shift = (from: string, to: string): string => (from === to ? `= ${to}` : `= ${from} <b class="drop">→ ${to}</b>`);
const refundTitle = (name: string, cost: number): string => `Refund ${name} (+${cost} Laurel${cost === 1 ? "" : "s"}, ${REFUND_SEC} s rest)`;
const refundAllText = (spent: number): string => (spent > 0 ? `Refund · ${spent}` : "Refund");
const wonTotalText = (won: number): string => `${won}/${TOTAL_TIERS}`;

function setTitle(el: HTMLElement, text: string): void {
  if (el.title !== text) el.title = text;
}

function gateShort(g?: Gate): string {
  if (g?.psi) return "ψ";
  if (g?.boosts) return `Boost ${g.boosts}`;
  if (g?.shifts) return `Shift ${g.shifts}`;
  if (g?.markups) return "Markup";
  return "Locked";
}

function gateFull(g?: Gate): string {
  if (g?.psi) return "Requires ψ scale";
  if (g?.boosts) return `Requires Factor Boost ${g.boosts}`;
  if (g?.shifts) return `Requires Factor Shift ${g.shifts}`;
  if (g?.markups) return "Requires Markup";
  return "";
}

function giftText(key: number): string {
  const brood = key >= 100;
  const val = GIFT[key % 100].value;
  if (val === 0) return "n₀ = base";
  return brood ? `n₀ = base · +${val} heads` : `n₀ = base + ${val}`;
}

function dropReason(d: ReturnType<typeof duelStart>): string {
  const parts: string[] = [];
  if (d.pulse) parts.push("Halved by Hydria");
  if (d.divisor > 1) parts.push(`Lowered by the starting counter ${d.divisor}`);
  return parts.join("; ");
}

function regrowthShift(d: ReturnType<typeof duelStart>): string {
  const label = regrowthLabel(d.regrowth);
  if (d.divisor <= 1 && !d.pulse) return `= ${label}`;
  const why = dropReason(d);
  if (d.regrowth.kind !== "const") return `= ${label} <b class="drop" title="${why}">↓</b>`;
  const to = numText(effRegrowth(d.regrowth.c, d.divisor, d.pulse));
  return label === to ? `= ${to}` : `= ${label} <b class="drop" title="${why}">→ ${to}</b>`;
}

function startHtml(s: State, style: Style): string {
  const d = duelStart(s, style);
  const cls = CLASSES[duelClass(s, style)];
  const clsTitle = d.trimmed ? `Zeus trims the hydra to the ${cls.name} limit (base ${cls.base})` : `${cls.name} class (base ${cls.base})`;
  const clsHtml = `<span title="${clsTitle}">${d.trimmed ? BOLT : ""}${cls.name}</span>`;
  const head = d.brood > 0 ? ` · +${d.brood} heads` : "";
  return `${clsHtml} · r ${regrowthShift(d)} · n₀ ${shift(numText(d.trimmed ? d.from : startCount(s)), numText(d.n0))}${head}`;
}

const wornNames = (mask: number): string =>
  ASPECTS.filter((_, i) => mask & (1 << i))
    .map((a) => a.name)
    .join(" · ");

function tierHtml(ladder: readonly TierSpec[], tier: number): string {
  const goal = ladder[tier];
  if (!goal) return ICON.check;
  const perk = goal.perk ? ` · <span title="${PERKS[goal.perk].text}">${ICON.perk}${PERKS[goal.perk].name}</span>` : "";
  const laurel = goal.laurels > 0 ? ` · +${laurelCost(goal.laurels)}` : "";
  const apple = goal.apples > 0 ? ` · +${appleCost(goal.apples)}` : "";
  return `≥ <span class="label strong">${goalHtml(goal.goal)}</span>${laurel}${apple}${perk}`;
}

function foeTag(a: OpponentSpec): string {
  return `<span class="ally-tag" title="${a.name}: ${a.text ?? ""}"><i class="tok ally">${emblemSvg(a.glyph, "")}</i>${a.name}</span>`;
}

/** Returns the hint of an opponent, or the opponents whose single rules it combines. */
function hintHtml(spec: OpponentSpec): string {
  if (spec.text) return spec.text;
  const parts = OPPONENTS.filter((o) => {
    const keys = Object.keys(o.rules) as RuleId[];
    return keys.length === 1 && spec.rules[keys[0]];
  });
  return parts.map(foeTag).join(" + ");
}

function ruleHtml(spec: OpponentSpec, tier: number): string {
  const allies = spec.tiers[tier]?.allies;
  if (!allies || allies.length === 0) return hintHtml(spec);
  return `${hintHtml(spec)} <span class="allies">· + ${allies.map((id) => foeTag(opponent(id))).join(" ")}</span>`;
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
}

function refundButton(act: () => void): HTMLButtonElement {
  const b = button("−", act, "small");
  b.setAttribute("aria-label", "Refund");
  return b;
}

function duelsView(game: Game): View {
  const root = h("div", "arena-build");

  const regrowth = section(root, "Regrowth");
  const steadyRow = regrowth.box.appendChild(h("div", "picks"));
  const steady: Pill[] = STEADY.map((step, i) => {
    const b = button("", () => (ownsRung(game.s, i) ? game.pickRegrowth(i) : game.buySteady()));
    b.innerHTML = step.label;
    b.style.order = String(i * 2);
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
    back.title = refundTitle(`r = ${spec.label}`, spec.cost);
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
    b.style.order = String(i * 2);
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

  const foeSec = section(root, "Opponents");
  foeSec.box.append(h("div", "duel-rule", DUEL_RULE));
  const foes = foeSec.box.appendChild(h("div", "foe-list"));
  const cards = OPPONENTS.map((spec) => {
    const el = foes.appendChild(h("div", "foe-row"));
    const name = h("span", "name");
    name.innerHTML = `<i class="tok">${emblemSvg(spec.glyph, "")}</i>${spec.name}`;
    const record = h("span", "record");
    const next = h("span", "next");
    const duel = button("Duel", () => game.duel(spec.id), "primary");
    duel.dataset["mood"] = "fight";
    const rule = h("div", "rule");
    const start = h("div", "stats");
    put(el, name, record, next, duel, rule, start);
    const recordText = (key: number): string => `${key}/${spec.tiers.length}`;
    const nextHtml = (key: number): string => tierHtml(spec.tiers, key);
    const ruleText = (key: number): string => ruleHtml(spec, key);
    return { spec, el, record, rule, start, next, duel, recordText, nextHtml, ruleText };
  });

  const updateSteady = (s: State, have: number, pick: number, open: boolean): void => {
    const ownedRank = s.arena.steady;
    for (const { b, i, plain, priced } of steady) {
      const owned = i <= ownedRank;
      const next = i === ownedRank + 1;
      const shown = owned || (next && gateMet(s, STEADY[i].gate));
      setShown(b, shown);
      setClass(b, "owned", owned);
      setPicked(b, i === pick);
      setHtml(b, next ? priced : plain);
      setOff(b, !open || (next && have < STEADY[i].cost));
    }
    setShown(steadyBack, ownedRank > 0);
    if (ownedRank > 0) {
      steadyBack.style.order = String(ownedRank * 2 + 1);
      setTitle(steadyBack, refundTitle(`Steady ${STEADY[ownedRank].label}`, STEADY[ownedRank].cost));
      setOff(steadyBack, !open);
    }
  };

  const updateLaws = (s: State, have: number, pick: number, open: boolean): void => {
    for (const { spec, i, idx, sw, back, row, priced } of laws) {
      const owned = s.arena.laws[i];
      const shown = owned || gateMet(s, spec.gate);
      setShown(row.el, shown);
      if (!shown) continue;
      setShown(back, owned);
      setOff(back, !open);
      setAction(sw, owned, pick === idx, priced, have >= spec.cost, open);
    }
  };

  const updateGift = (s: State, have: number, open: boolean): void => {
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
      setOff(b, !open || (next && have < GIFT[i].cost));
    }
    setShown(giftBack, ownedRank > 0);
    if (ownedRank > 0) {
      giftBack.style.order = String(ownedRank * 2 + 1);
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
    if (any) setTextOf(aspectBox.value, worn, wornNames);
  };

  const updateFoes = (s: State, open: boolean): void => {
    const dueling = game.dueling();
    const last = game.lastStyle;
    let won = 0;
    for (const card of cards) {
      const { spec, el, record, rule, start, next, duel, recordText, nextHtml, ruleText } = card;
      const tier = s.arena.tiers[spec.id];
      won += Math.min(tier, spec.tiers.length);
      const shown = gateMet(s, spec.gate);
      setShown(el, shown);
      if (!shown) continue;
      const done = tier >= spec.tiers.length;
      setClass(el, "done", done);
      setTextOf(record, tier, recordText);
      setHtmlOf(next, tier, nextHtml);
      setShown(duel, !done);
      setShown(start, !done);
      setHtmlOf(rule, tier, ruleText);
      if (done) continue;
      const ready = tierOpen(s, spec.id);
      const rest = Math.ceil(restLeft(s, spec.id) / 1000);
      setHtml(start, startHtml(s, spec.id));
      setClass(next, "locked", !ready);
      const gate = spec.tiers[tier]?.gate;
      const locked = !ready;
      setClass(duel, "primary", !locked);
      setClass(duel, "locked-btn", locked);
      const label = rest > 0 ? restText(rest) : locked ? gateShort(gate) : "Duel";
      if (duel.textContent !== label) duel.textContent = label;
      const tip = rest > 0 ? "Resting" : locked ? gateFull(gate) : last === spec.id ? hint("duel") : "";
      setTitle(duel, tip);
      setOff(duel, dueling || rest > 0 || !open || locked);
    }
    setTextOf(foeSec.value, won, wonTotalText);
  };

  return {
    root,
    update: (s) => {
      const open = arenaOpen(s);
      const have = laurels(s);
      const pick = pickedRung(s);
      setHtmlOf(regrowth.value, pick, regrowthHtml);
      updateSteady(s, have, pick, open);
      updateLaws(s, have, pick, open);
      updateGift(s, have, open);
      updateAspects(s, have, open);
      updateFoes(s, open);
    },
  };
}

function perksView(game: Game): View {
  const root = h("div", "arena-perks");
  const rows = PERK_IDS.map((id) => {
    const sw = toggle(() => game.togglePerk(id));
    const head = put(h("div", "stack-head"), h("span", "name", PERKS[id].name));
    const note = h("div", "note");
    note.innerHTML = prose(PERKS[id].text);
    const el = put(h("div", "row stack"), put(h("div", "grow"), head, note), sw);
    root.append(el);
    return { id, el, sw };
  });

  return {
    root,
    update: (s) => {
      const open = arenaOpen(s);
      for (const { id, el, sw } of rows) {
        const earned = earnedPerk(s, id);
        setShown(el, earned);
        if (!earned) continue;
        setToggle(sw, s.settings.perks[id]);
        setOff(sw, !open);
      }
    },
  };
}

/** Creates the Arena tab: Laurel header, Duels, and Perks. */
export function arenaPage(game: Game, tabs: Tabs): Page {
  const page = tabbedPage(
    tabs,
    TAB.arena,
    [
      { name: "Duels", view: duelsView(game) },
      { name: "Perks", view: perksView(game), visible: (s) => PERK_IDS.some((id) => earnedPerk(s, id)) },
    ],
    (root) => {
      root.classList.add("arena-page");
      const refund = button("", () => game.refundAllArena(), "small");
      refund.title = `Refund all abilities (${REFUND_SEC} s rest)`;
      const balance = glyphed(line(root, "Laurels", refund), ICON.laurels);
      balance.el.classList.add("arena-head");
      return (s) => {
        const earned = laurelsEarned(s);
        const spent = laurelsSpent(s);
        const have = earned - spent;
        setHtml(balance.value, earned > 0 ? `<b>${have}</b> <span class="faint">/ ${earned}</span>` : "<b>0</b>");
        setShown(refund, earned > 0);
        if (earned > 0) {
          setTextOf(refund, spent, refundAllText);
          setOff(refund, spent === 0 || !arenaOpen(s));
        }
      };
    },
  );
  return page;
}
