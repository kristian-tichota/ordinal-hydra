import { ASPECTS, BROOD, CLASSES, type ClassId, DUEL_RULE, DUEL_RULE_DROPS, GIFT, type Gate, LAWS, type Lesson, OPPONENTS, type OpponentSpec, PERKS, REFUND_REST_MS, type RuleId, STEADY, TRIM_RULE, type TierSpec } from "../../config";
import { PERK_IDS, activeGiftMode, arenaOpen, earnedPerk, gateMet, laurels, laurelsEarned, laurelsSpent, opponent, ownsRung, pickedGift, pickedRung, restLeft, tierOpen, weighIn, wornMask } from "../../game/arena";
import type { State } from "../../game/state";
import { omegaPow, toHtml } from "../../math/ordinal";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtml, setHtmlOf, setOff, setShown, setText, setTextOf } from "../dom";
import { ICON, appleCost, emblemSvg, goalHtml, laurelCost, prose } from "../format";
import { hint } from "../keys";
import { type View, faint, glyphed, line, section, setPicked, setToggle, toggle } from "../kit";
import { tabbedPage } from "../subtabs";
import { type Page, TAB, type Tabs } from "../tabs";

const TOTAL_TIERS = OPPONENTS.reduce((sum, o) => sum + o.tiers.length, 0);
const REFUND_SEC = Math.round(REFUND_REST_MS / 1000);
const BOLT = `<i class="bolt">${emblemSvg("bolt", "")}</i>`;

const restText = (sec: number): string => (sec < 60 ? `${sec} s` : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`);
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
  if (val === 0) return "Start counter = base";
  return brood ? `Start counter = base; +${val} root heads` : `Start counter = base + ${val}`;
}

function trimHtml(id: ClassId): string {
  const cls = CLASSES[id];
  return `<span class="cls" title="Zeus trims the hydra to the ${cls.name} limit">${BOLT}&lt; ${toHtml(omegaPow(cls.bound))}, base ${cls.base}</span>`;
}

function tierHtml(ladder: readonly TierSpec[], tier: number): string {
  const goal = ladder[tier];
  if (!goal) return ICON.check;
  const perk = goal.perk ? `<span title="${PERKS[goal.perk].name}: ${PERKS[goal.perk].text}">${ICON.perk}<span class="perk-name">${PERKS[goal.perk].name}</span></span>` : "";
  const prize = [goal.laurels > 0 ? laurelCost(goal.laurels) : "", goal.apples > 0 ? appleCost(goal.apples) : "", perk].filter(Boolean).join(" ");
  return `Σ ≥ <span class="label strong">${goalHtml(goal.goal)}</span>${prize ? ` <span class="prize">→ ${prize}</span>` : ""}`;
}

function foeTag(a: OpponentSpec): string {
  return `<span class="ally-tag" title="${a.name}: ${a.text ?? ""}"><i class="tok ally">${emblemSvg(a.glyph, "")}</i>${a.name}</span>`;
}

/** Returns the opponents whose single rules an opponent combines. */
function parts(spec: OpponentSpec): OpponentSpec[] {
  return OPPONENTS.filter((o) => {
    const keys = Object.keys(o.rules) as RuleId[];
    return keys.length === 1 && spec.rules[keys[0]];
  });
}

/** Returns the hint of an opponent, or the opponents whose single rules it combines. */
function hintHtml(spec: OpponentSpec): string {
  return spec.text ?? parts(spec).map(foeTag).join(" + ");
}

const CLOSED = ' <span class="faint">· closed in Challenges</span>';

/** Returns the header line of a lesson: its name and its setup. */
function setupText(name: string, l: Lesson): string {
  const gift = l.brood ? ` · Gift +${l.brood}` : "";
  const regrowth = l.regrowth.kind === "const" ? ` · regrowth ${l.regrowth.c}` : "";
  return `${name}${gift}${regrowth} · start counter ${l.start}`;
}

function ruleHtml(spec: OpponentSpec, tier: number): string {
  const allies = spec.tiers[tier]?.allies;
  const own = hintHtml(spec);
  if (!allies || allies.length === 0) return own;
  const tags = allies.map((id) => foeTag(opponent(id))).join(" + ");
  return own ? `${own} <span class="allies">· ${tags}</span>` : tags;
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

function duelsView(game: Game): View {
  const root = h("div", "arena-build");
  const refund = button("", () => game.refundAllArena(), "small");
  refund.title = `Refund all abilities (${REFUND_SEC} s rest)`;
  const balance = glyphed(line(root, "Laurels", refund), ICON.laurels);
  balance.el.classList.add("arena-head");
  const updateHead = (s: State, open: boolean): void => {
    const earned = laurelsEarned(s);
    const spent = laurelsSpent(s);
    setHtml(balance.value, (earned > 0 ? `<b>${earned - spent}</b> <span class="faint">/ ${earned}</span>` : "<b>0</b>") + (open ? "" : CLOSED));
    setShown(refund, earned > 0);
    if (earned === 0) return;
    setTextOf(refund, spent, refundAllText);
    setOff(refund, spent === 0 || !open);
  };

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

  const foeSec = section(root, "Opponents");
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
    put(el, name, record, next, duel, rule);
    const hints = [...spec.tiers.map((_, t) => ruleHtml(spec, t)), hintHtml(spec)];
    const trims = spec.tiers.map((t) => trimHtml(t.cls));
    const recordText = (key: number): string => `${Math.min(key, spec.tiers.length)}/${spec.tiers.length}`;
    const nextHtml = (key: number): string => tierHtml(spec.tiers, key);
    const ruleText = (key: number): string => {
      const hint = hints[key >> 1];
      return key & 1 ? (hint ? `${trims[key >> 1]} · ${hint}` : trims[key >> 1]) : hint;
    };
    return { spec, el, record, rule, hints, next, duel, recordText, nextHtml, ruleText };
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

  const updateFoes = (s: State, open: boolean): void => {
    const dueling = game.dueling() && !game.teaching();
    const last = game.lastStyle;
    let won = 0;
    for (const card of cards) {
      const { spec, el, record, rule, hints, next, duel, recordText, nextHtml, ruleText } = card;
      const tier = s.arena.tiers[spec.id];
      won += Math.min(tier, spec.tiers.length);
      const shown = gateMet(s, spec.gate);
      setShown(el, shown);
      if (!shown) continue;
      const done = tier >= spec.tiers.length;
      const ready = tierOpen(s, spec.id);
      setClass(el, "done", done);
      setClass(el, "gated", !done && !ready);
      setTextOf(record, tier, recordText);
      setHtmlOf(next, tier, nextHtml);
      setShown(duel, !done);
      const at = Math.min(tier, spec.tiers.length);
      const trimmed = !done && weighIn(s, spec.tiers[at].cls).trimmed;
      setShown(rule, trimmed || hints[at] !== "");
      setHtmlOf(rule, at * 2 + (trimmed ? 1 : 0), ruleText);
      if (done) continue;
      const rest = Math.ceil(restLeft(s, spec.id) / 1000);
      setClass(next, "locked", !ready);
      const gate = spec.tiers[tier]?.gate;
      const locked = !ready;
      setClass(duel, "primary", !locked);
      setClass(duel, "locked-btn", locked);
      const label = locked ? gateShort(gate) : rest > 0 ? restText(rest) : "Duel";
      if (duel.textContent !== label) duel.textContent = label;
      const tip = locked ? gateFull(gate) : rest > 0 ? "Resting" : last === spec.id ? hint("duel") : "";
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
      updateHead(s, open);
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
      for (const { id, el, sw } of rows) {
        const earned = earnedPerk(s, id);
        setShown(el, earned);
        if (earned) setToggle(sw, s.settings.perks[id]);
      }
    },
  };
}

/** Lists the base rule and each revealed single rule with the lesson that shows it. */
function rulesView(game: Game): View & { count: (s: State) => number } {
  const root = h("div", "arena-rules");
  let on: HTMLButtonElement | null = null;
  const add = (icon: string, name: string, text: string, lesson: Lesson | null, foe: OpponentSpec, shown: (s: State) => boolean): { el: HTMLElement; play: HTMLButtonElement | null; note: HTMLElement; shown: (s: State) => boolean } => {
    const note = h("div", "note", text);
    const head = h("div", "stack-head");
    head.innerHTML = `<span class="name">${name}</span>${icon}`;
    const el = put(h("div", "row stack"), put(h("div", "grow"), head, note));
    root.append(el);
    if (!lesson) return { el, play: null, note, shown };
    const who = setupText(name, lesson);
    const play = button(
      "",
      () => {
        game.lesson(foe.id, foe.rules, lesson, who, note.textContent ?? "");
        if (!game.teaching()) return;
        on?.classList.remove("on");
        on = play;
        play.classList.add("on");
      },
      "small",
    );
    play.innerHTML = ICON.play;
    play.title = "Show the rule";
    play.setAttribute("aria-label", `Show the rule: ${name}`);
    play.dataset["lesson"] = name;
    el.append(play);
    return { el, play, note, shown };
  };
  const trims = (s: State): boolean =>
    OPPONENTS.some((o) => {
      const tier = o.tiers[s.arena.tiers[o.id]];
      return tier !== undefined && gateMet(s, o.gate) && weighIn(s, tier.cls).trimmed;
    });
  const plain = OPPONENTS[0];
  const rows = [
    add("", "Duel", DUEL_RULE, plain.lesson!, plain, () => true),
    add(BOLT, "Zeus", TRIM_RULE, null, plain, trims),
    ...LAWS.map((l, i) => add("", l.label, `Regrowth = ${l.label.toLowerCase()}`, l.lesson!, plain, (s) => s.arena.laws[i] || gateMet(s, l.gate))),
    add("", BROOD.name, BROOD.text, BROOD.lesson, plain, (s) => s.arena.brood || gateMet(s, BROOD.gate)),
    ...ASPECTS.map((a, i) => add(emblemSvg(a.glyph, "g charm"), a.name, a.text, a.lesson, plain, (s) => s.arena.aspects[i] || gateMet(s, a.gate))),
    ...OPPONENTS.filter((o) => o.lesson && o.text).map((o) => add(`<i class="tok">${emblemSvg(o.glyph, "")}</i>`, o.name, o.text!, o.lesson!, o, (s) => gateMet(s, o.gate))),
  ];
  return {
    root,
    count: (s) => rows.reduce((n, r) => n + (r.play && r.shown(s) ? 1 : 0), 0),
    update: (s) => {
      const busy = game.dueling() && !game.teaching();
      if (on && !game.teaching()) {
        on.classList.remove("on");
        on = null;
      }
      const drops = ASPECTS.some((a, i) => a.id === "spire" && (s.arena.aspects[i] || gateMet(s, a.gate))) || OPPONENTS.some((o) => (o.rules.lull || o.rules.blood) && gateMet(s, o.gate));
      setText(rows[0].note, drops ? DUEL_RULE + DUEL_RULE_DROPS : DUEL_RULE);
      for (const r of rows) {
        setShown(r.el, r.shown(s));
        if (r.play) setOff(r.play, busy);
      }
    },
  };
}

/** Creates the Arena tab: Duels with the Laurel balance, Perks, and Rules. */
export function arenaPage(game: Game, tabs: Tabs): Page {
  const rules = rulesView(game);
  const page = tabbedPage(tabs, TAB.arena, [
    { name: "Duels", view: duelsView(game) },
    { name: "Perks", view: perksView(game), visible: (s) => PERK_IDS.some((id) => earnedPerk(s, id)) },
    { name: "Rules", view: rules, news: rules.count, greet: (s) => laurelsEarned(s) === 0 },
  ]);
  page.root.classList.add("arena-page");
  return page;
}
