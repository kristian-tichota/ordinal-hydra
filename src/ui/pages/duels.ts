import { CLASSES, type ClassId, OPPONENTS, type OpponentSpec, PERKS, type TierSpec } from "../../config";
import { arenaOpen, gateMet, laurelsEarned, laurelsSpent, opponent, restLeft, tierOpen, weighIn } from "../../game/arena";
import type { State } from "../../game/state";
import { omegaPow, toHtml } from "../../math/ordinal";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtml, setHtmlOf, setOff, setShown, setTextOf, setTitle } from "../dom";
import { ICON, appleCost, foeTokens, goalHtml, laurelCost } from "../format";
import { hint } from "../keys";
import { type View, glyphed, line, section } from "../kit";
import { REFUND_SEC, abilities, gateFull, gateShort } from "./abilities";

const TOTAL_TIERS = OPPONENTS.reduce((sum, o) => sum + o.tiers.length, 0);
const CLOSED = ' <span class="faint">(closed in Challenges)</span>';

const restText = (sec: number): string => (sec < 60 ? `${sec} s` : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`);
const refundAllText = (spent: number): string => (spent > 0 ? `Refund ${spent}` : "Refund");
const wonTotalText = (won: number): string => `${won} / ${TOTAL_TIERS}`;

function trimHtml(id: ClassId): string {
  const cls = CLASSES[id];
  return `<span class="cls" title="Size limit">${ICON.limit}below ${toHtml(omegaPow(cls.bound))}, base ${cls.base}</span>`;
}

function tierHtml(ladder: readonly TierSpec[], tier: number): string {
  const goal = ladder[tier];
  if (!goal) return ICON.check;
  const perk = goal.perk ? `${ICON.perk}<span class="perk-name">${PERKS[goal.perk].name}</span>` : "";
  const prize = [goal.laurels > 0 ? laurelCost(goal.laurels) : "", goal.apples > 0 ? appleCost(goal.apples) : "", perk].filter(Boolean).join(" ");
  return `Score ≥ <span class="label strong">${goalHtml(goal.goal)}</span>${prize ? ` <span class="prize">→ ${prize}</span>` : ""}`;
}

/** Shows an extra opponent as its rule signs, named in the hover title. */
const foeTag = (a: OpponentSpec): string => `<span class="ally-tag" title="${a.name}">${foeTokens(a, "tok ally")}</span>`;

/** Shows the extra rules that join a goal as signs, or returns "". */
function extrasHtml(spec: OpponentSpec, tier: number): string {
  const allies = spec.tiers[tier]?.allies;
  if (!allies || allies.length === 0) return "";
  return `Extra rules ${allies.map((id) => foeTag(opponent(id))).join("")}`;
}

function foes(game: Game, root: HTMLElement): (s: State, open: boolean) => void {
  const foeSec = section(root, "Opponents");
  const list = foeSec.box.appendChild(h("div", "foe-list"));
  const cards = OPPONENTS.map((spec) => {
    const el = list.appendChild(h("div", "foe-row"));
    const name = h("span", "name");
    name.innerHTML = `${foeTokens(spec)}${spec.name}`;
    const record = h("span", "record");
    const allies = h("span", "allies");
    const next = h("span", "next");
    const duel = button("Duel", () => game.duel(spec.id), "primary");
    duel.dataset["mood"] = "fight";
    const rule = h("span", "rule");
    put(el, name, record, allies, duel, put(h("div", "info"), next, rule));
    const hints = [...spec.tiers.map((_, t) => extrasHtml(spec, t)), ""];
    const trims = [...spec.tiers.map((t) => trimHtml(t.cls)), ""];
    const recordText = (key: number): string => `${Math.min(key, spec.tiers.length)} / ${spec.tiers.length}`;
    const nextHtml = (key: number): string => tierHtml(spec.tiers, key);
    const hintHtml = (key: number): string => hints[key] ?? "";
    const trimHtmlOf = (key: number): string => trims[key] ?? "";
    return { spec, el, record, allies, rule, hints, next, duel, recordText, nextHtml, hintHtml, trimHtmlOf };
  });

  return (s, open) => {
    const dueling = game.dueling() && !game.teaching();
    const last = game.lastStyle;
    let won = 0;
    for (const card of cards) {
      const { spec, el, record, allies, rule, hints, next, duel, recordText, nextHtml, hintHtml, trimHtmlOf } = card;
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
      setShown(allies, hints[at] !== "");
      setHtmlOf(allies, at, hintHtml);
      setShown(rule, trimmed);
      setHtmlOf(rule, at, trimHtmlOf);
      if (done) continue;
      const rest = Math.ceil(restLeft(s, spec.id) / 1000);
      setClass(next, "locked", !ready);
      const gate = spec.tiers[tier]?.gate;
      const locked = !ready;
      setClass(duel, "primary", !locked);
      setClass(duel, "locked-btn", locked);
      const label = locked ? gateShort(gate) : rest > 0 ? restText(rest) : "Duel";
      if (duel.textContent !== label) duel.textContent = label;
      const tip = locked ? gateFull(gate) : rest > 0 ? "Cooldown" : last === spec.id ? hint("duel") : "";
      setTitle(duel, tip);
      setOff(duel, dueling || rest > 0 || !open || locked);
    }
    setTextOf(foeSec.value, won, wonTotalText);
  };
}

/** Lists the Arena point balance, the abilities, and the opponents. */
export function duelsView(game: Game): View {
  const root = h("div", "arena-build");
  const refund = button("", () => game.refundAllArena(), "small");
  refund.title = `Refund all abilities (${REFUND_SEC} s cooldown)`;
  const balance = glyphed(line(root, "Arena points", refund), ICON.laurels);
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
