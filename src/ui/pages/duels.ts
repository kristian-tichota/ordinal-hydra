import { CLASSES, type ClassId, OPPONENTS, type OpponentSpec, PERKS, type RuleId, type TierSpec } from "../../config";
import { arenaOpen, gateMet, laurelsEarned, laurelsSpent, opponent, restLeft, tierOpen, weighIn } from "../../game/arena";
import type { State } from "../../game/state";
import { omegaPow, toHtml } from "../../math/ordinal";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtml, setHtmlOf, setOff, setShown, setTextOf, setTitle } from "../dom";
import { ICON, appleCost, emblemSvg, goalHtml, laurelCost } from "../format";
import { hint } from "../keys";
import { type View, glyphed, line, section } from "../kit";
import { REFUND_SEC, abilities, gateFull, gateShort } from "./abilities";

const TOTAL_TIERS = OPPONENTS.reduce((sum, o) => sum + o.tiers.length, 0);
const CLOSED = ' <span class="faint">· closed in Challenges</span>';

const restText = (sec: number): string => (sec < 60 ? `${sec} s` : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`);
const refundAllText = (spent: number): string => (spent > 0 ? `Refund · ${spent}` : "Refund");
const wonTotalText = (won: number): string => `${won} / ${TOTAL_TIERS}`;

function trimHtml(id: ClassId): string {
  const cls = CLASSES[id];
  return `<span class="cls" title="Zeus trims the hydra to the ${cls.name} limit">${ICON.bolt}&lt; ${toHtml(omegaPow(cls.bound))}, base ${cls.base}</span>`;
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

function ruleHtml(spec: OpponentSpec, tier: number): string {
  const allies = spec.tiers[tier]?.allies;
  const own = hintHtml(spec);
  if (!allies || allies.length === 0) return own;
  const tags = allies.map((id) => foeTag(opponent(id))).join(" + ");
  return own ? `${own} <span class="allies">· ${tags}</span>` : tags;
}

function foes(game: Game, root: HTMLElement): (s: State, open: boolean) => void {
  const foeSec = section(root, "Opponents");
  const list = foeSec.box.appendChild(h("div", "foe-list"));
  const cards = OPPONENTS.map((spec) => {
    const el = list.appendChild(h("div", "foe-row"));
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
    const recordText = (key: number): string => `${Math.min(key, spec.tiers.length)} / ${spec.tiers.length}`;
    const nextHtml = (key: number): string => tierHtml(spec.tiers, key);
    const ruleText = (key: number): string => {
      const hint = hints[key >> 1];
      return key & 1 ? (hint ? `${trims[key >> 1]} · ${hint}` : trims[key >> 1]) : hint;
    };
    return { spec, el, record, rule, hints, next, duel, recordText, nextHtml, ruleText };
  });

  return (s, open) => {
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
}

/** Lists the Laurel balance, the abilities, and the opponents. */
export function duelsView(game: Game): View {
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
  const updateAbilities = abilities(game, root);
  const updateFoes = foes(game, root);
  return {
    root,
    update: (s) => {
      const open = arenaOpen(s);
      updateHead(s, open);
      updateAbilities(s, open);
      updateFoes(s, open);
    },
  };
}
