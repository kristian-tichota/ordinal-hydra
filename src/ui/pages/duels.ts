import { CLASSES, type ClassId, OPPONENTS, type OpponentSpec, PERKS, REST_CAP_MS, REST_MS, type TierSpec } from "../../config";
import { arenaOpen, gateMet, laurelsEarned, laurelsSpent, opponent, restLeft, tierOpen, weighIn } from "../../game/arena";
import type { State } from "../../game/state";
import { omegaPow, toHtml } from "../../math/ordinal";
import type { Game } from "../contract";
import { button, h, put, setClass, setDescription, setHtml, setHtmlOf, setOff, setShown, setTextOf, setTitle } from "../dom";
import { ICON, appleCost, escapeHtml, foeTokens, goalHtml, laurelCost } from "../format";
import { formulaHtml, texHtml } from "../tex";
import { hint } from "../keys";
import { type View, glyphed, line, section } from "../kit";
import { type DemoDeck, abilities, createDemos, gateFull, gateShort } from "./abilities";

const TOTAL_TIERS = OPPONENTS.reduce((sum, o) => sum + o.tiers.length, 0);
const CLOSED = ' <span class="faint">(closed in Challenges)</span>';
const REST_HINT = `A loss blocks this opponent for ${REST_MS / 1000} seconds. Consecutive losses double the wait up to ${REST_CAP_MS / 1000} seconds. A win clears the streak.`;

const restText = (sec: number): string => (sec < 60 ? `${sec} s` : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`);
const refundAllText = (spent: number): string => (spent > 0 ? `Refund ${spent}` : "Refund");
const wonTotalText = (won: number): string => `${won} / ${TOTAL_TIERS}`;

const tierHint = (ready: boolean, text: string): string => ready && text ? ` data-tip="${escapeHtml(text)}"` : "";

function tierView(render: (tier: number, ready: boolean) => string): (key: number) => string {
  return (key) => render(Math.floor(key / 2), key % 2 === 1);
}

function trimHtml(id: ClassId, ready: boolean): string {
  const cls = CLASSES[id];
  return `<span class="cls"${tierHint(ready, "Only the duel uses this smaller hydra. The main ordinal stays unchanged.")}>${ICON.limit}below ${texHtml(toHtml(omegaPow(cls.bound)))}, base ${cls.base}</span>`;
}

function tierHtml(ladder: readonly TierSpec[], tier: number, ready: boolean): string {
  const goal = ladder[tier];
  if (!goal) return ICON.check;
  const perk = goal.perk ? `${ICON.perk}<span class="perk-name"${tierHint(ready, PERKS[goal.perk].text)}>${PERKS[goal.perk].name}</span>` : "";
  const prize = [goal.laurels > 0 ? laurelCost(goal.laurels) : "", goal.apples > 0 ? appleCost(goal.apples) : "", perk].filter(Boolean).join(" ");
  return `Score ≥ <span class="label strong">${formulaHtml(goalHtml(goal.goal))}</span>${prize ? ` <span class="prize">→ ${prize}</span>` : ""}`;
}

/** Shows an extra opponent with its rule sign, name, and hover rule text. */
const foeTag = (a: OpponentSpec, comma: boolean, ready: boolean): string => `<span class="ally-tag"${tierHint(ready, a.text ?? "")}>${foeTokens(a, "tok ally")}${a.name}${comma ? "," : ""}</span>`;

/** Returns the combined rule summary for an opponent without its own text. */
function combinedTip(spec: OpponentSpec): string {
  if (spec.text) return "";
  const keys = Object.keys(spec.rules) as (keyof OpponentSpec["rules"])[];
  return OPPONENTS.filter((p) => p.text && keys.some((k) => p.rules[k]))
    .map((p) => `${p.name}: ${p.text}`)
    .join("\n");
}

/** Builds the rule line of an opponent at tier: its own rule and any extra tier rules. */
function descHtml(spec: OpponentSpec, tier: number, ready: boolean): string {
  const parts: string[] = [];
  if (spec.text) parts.push(escapeHtml(spec.text));
  const allies = spec.tiers[tier]?.allies;
  if (allies && allies.length > 0) parts.push(`<span class="allies">Extra: ${allies.map((id, i) => foeTag(opponent(id), i < allies.length - 1, ready)).join(" ")}</span>`);
  return parts.join(" · ");
}

function foes(game: Game, root: HTMLElement, demos: DemoDeck): (s: State, open: boolean) => void {
  const foeSec = section(root, "Opponents", undefined, "Each win pays for one goal, even if the score also meets the next goal.");
  const list = foeSec.box.appendChild(h("div", "foe-list"));
  const cards = OPPONENTS.map((spec) => {
    const el = list.appendChild(h("div", "foe-row"));
    const name = h("span", "name");
    name.innerHTML = `${foeTokens(spec)}${spec.name}`;
    const record = h("span", "record");
    const play = spec.lesson && spec.id !== "heracles" ? demos.button(spec.name, spec.lesson, spec, spec.text ?? "") : null;
    const duel = button("Duel", () => game.duel(spec.id), "primary");
    duel.dataset["mood"] = "fight";
    const acts = put(h("div", "foe-acts"), ...(play ? [play, duel] : [duel]));
    const desc = h("div", "foe-desc");
    const next = h("span", "next");
    const rule = h("span", "rule");
    put(el, name, record, acts, desc, put(h("div", "info"), next, rule));
    const partTip = combinedTip(spec);
    const recordText = (key: number): string => `${Math.min(key, spec.tiers.length)} / ${spec.tiers.length}`;
    const nextHtml = tierView((tier, ready) => tierHtml(spec.tiers, tier, ready));
    const descHtmlOf = tierView((tier, ready) => descHtml(spec, tier, ready));
    const trimHtmlOf = tierView((tier, ready) => trimHtml(spec.tiers[tier].cls, ready));
    return { spec, el, record, play, acts, desc, partTip, rule, next, duel, recordText, nextHtml, descHtmlOf, trimHtmlOf };
  });

  return (s, open) => {
    const dueling = game.dueling() && !game.teaching();
    const last = game.lastStyle;
    let won = 0;
    for (const card of cards) {
      const { spec, el, record, play, acts, desc, partTip, rule, next, duel, recordText, nextHtml, descHtmlOf, trimHtmlOf } = card;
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
      const key = tier * 2 + Number(ready);
      setHtmlOf(next, key, nextHtml);
      setShown(duel, !done);
      setShown(acts, !done || play !== null);
      setTitle(el, ready || done ? partTip || (done && spec.text ? spec.text : "") : "");
      const trimmed = !done && weighIn(s, spec.tiers[tier].cls).trimmed;
      setShown(desc, !done && Boolean(spec.text || spec.tiers[tier].allies?.length));
      if (!desc.hidden) setHtmlOf(desc, key, descHtmlOf);
      setShown(rule, trimmed);
      if (trimmed) setHtmlOf(rule, key, trimHtmlOf);
      if (done) continue;
      const rest = Math.ceil(restLeft(s, spec.id) / 1000);
      setClass(next, "locked", !ready);
      const gate = spec.tiers[tier]?.gate;
      const locked = !ready;
      setClass(duel, "primary", !locked);
      setClass(duel, "locked-btn", locked);
      const label = locked ? gateShort(gate) : rest > 0 ? restText(rest) : "Duel";
      setHtml(duel, label);
      setDescription(duel, locked ? gateFull(gate) : "");
      const tip = locked ? "" : rest > 0 ? REST_HINT : last === spec.id ? hint("duel") : "";
      setTitle(duel, tip);
      setOff(duel, dueling || rest > 0 || !open || locked);
    }
    setTextOf(foeSec.value, won, wonTotalText);
  };
}

/** Lists the Shield balance, base rule, abilities, and opponents with inline rules and demos. */
export function duelsView(game: Game): View {
  const root = h("div", "arena-build");
  const demos = createDemos(game);
  const refund = button("", () => game.refundAllArena(), "small");
  setTitle(refund, "This removes all purchased abilities. Perks and completed goals stay unlocked.");
  const balance = glyphed(line(root, "Shields", refund), ICON.laurels);
  setTitle(balance.value, "The first number is the unspent balance. The second includes Shields spent on abilities.");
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
  const updateAbilities = abilities(game, root, demos);
  const updateFoes = foes(game, root, demos);
  return {
    root,
    update: (s) => {
      const open = arenaOpen(s);
      updateHead(s, open);
      updateAbilities(s, open);
      updateFoes(s, open);
      demos.sync();
    },
  };
}
