import { CLASSES, type ClassId, DUEL_RULE, DUEL_RULE_DROPS, OPPONENTS, type OpponentSpec, PERKS, TRIM_RULE, type TierSpec } from "../../config";
import { arenaOpen, gateMet, laurelsEarned, laurelsSpent, opponent, restLeft, tierOpen, weighIn } from "../../game/arena";
import type { State } from "../../game/state";
import { omegaPow, toHtml } from "../../math/ordinal";
import type { Game } from "../contract";
import { button, h, put, setClass, setHtml, setHtmlOf, setOff, setShown, setText, setTextOf, setTitle } from "../dom";
import { ICON, appleCost, escapeHtml, foeTokens, goalHtml, laurelCost } from "../format";
import { hint } from "../keys";
import { type View, glyphed, line, section } from "../kit";
import { type DemoDeck, REFUND_SEC, abilities, createDemos, gateFull, gateShort } from "./abilities";

const TOTAL_TIERS = OPPONENTS.reduce((sum, o) => sum + o.tiers.length, 0);
const CLOSED = ' <span class="faint">(closed in Challenges)</span>';

const restText = (sec: number): string => (sec < 60 ? `${sec} s` : `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`);
const refundAllText = (spent: number): string => (spent > 0 ? `Refund ${spent}` : "Refund");
const wonTotalText = (won: number): string => `${won} / ${TOTAL_TIERS}`;

function trimHtml(id: ClassId): string {
  const cls = CLASSES[id];
  return `<span class="cls" title="Size limit: hydras above this are trimmed to the largest below it in this base">${ICON.limit}below ${toHtml(omegaPow(cls.bound))}, base ${cls.base}</span>`;
}

function tierHtml(ladder: readonly TierSpec[], tier: number): string {
  const goal = ladder[tier];
  if (!goal) return ICON.check;
  const perk = goal.perk ? `${ICON.perk}<span class="perk-name">${PERKS[goal.perk].name}</span>` : "";
  const prize = [goal.laurels > 0 ? laurelCost(goal.laurels) : "", goal.apples > 0 ? appleCost(goal.apples) : "", perk].filter(Boolean).join(" ");
  return `Score ≥ <span class="label strong">${goalHtml(goal.goal)}</span>${prize ? ` <span class="prize">→ ${prize}</span>` : ""}`;
}

/** Shows an extra opponent with its rule sign, name, and hover rule text. */
const foeTag = (a: OpponentSpec, comma: boolean): string => `<span class="ally-tag" title="${escapeHtml(a.text ?? "")}">${foeTokens(a, "tok ally")}${a.name}${comma ? "," : ""}</span>`;

/** Returns the combined rule summary for an opponent without its own text. */
function combinedTip(spec: OpponentSpec): string {
  if (spec.text) return "";
  const keys = Object.keys(spec.rules) as (keyof OpponentSpec["rules"])[];
  return OPPONENTS.filter((p) => p.text && keys.some((k) => p.rules[k]))
    .map((p) => `${p.name}: ${p.text}`)
    .join("\n");
}

/** Builds the rule line of an opponent at tier: its own rule and any extra tier rules. */
function descHtml(spec: OpponentSpec, tier: number): string {
  const parts: string[] = [];
  if (spec.text) parts.push(escapeHtml(spec.text));
  const allies = spec.tiers[tier]?.allies;
  if (allies && allies.length > 0) parts.push(`<span class="allies">Extra: ${allies.map((id, i) => foeTag(opponent(id), i < allies.length - 1)).join(" ")}</span>`);
  return parts.join(" · ");
}

function baseRuleBar(root: HTMLElement, demos: DemoDeck): (s: State) => void {
  const plain = OPPONENTS[0];
  const main = h("div", "rule-main", DUEL_RULE);
  const trim = h("div", "rule-trim");
  trim.innerHTML = `${ICON.limit}${escapeHtml(TRIM_RULE)}`;
  const play = demos.button("Base rule", plain.lesson!, plain, () => main.textContent ?? DUEL_RULE);
  root.append(put(h("div", "arena-rule"), put(h("div", "grow"), main, trim), play));
  return (s) => {
    const drops = OPPONENTS.some((o) => (o.rules.lull || o.rules.blood) && gateMet(s, o.gate));
    setText(main, drops ? DUEL_RULE_DROPS : DUEL_RULE);
    const trimmed = OPPONENTS.some((o) => {
      const tier = o.tiers[s.arena.tiers[o.id]];
      return tier !== undefined && gateMet(s, o.gate) && weighIn(s, tier.cls).trimmed;
    });
    setShown(trim, trimmed);
  };
}

function foes(game: Game, root: HTMLElement, demos: DemoDeck): (s: State, open: boolean) => void {
  const foeSec = section(root, "Opponents");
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
    const descs = [...spec.tiers.map((_, t) => descHtml(spec, t)), ""];
    const trims = [...spec.tiers.map((t) => trimHtml(t.cls)), ""];
    const partTip = combinedTip(spec);
    const recordText = (key: number): string => `${Math.min(key, spec.tiers.length)} / ${spec.tiers.length}`;
    const nextHtml = (key: number): string => tierHtml(spec.tiers, key);
    const descHtmlOf = (key: number): string => descs[key] ?? "";
    const trimHtmlOf = (key: number): string => trims[key] ?? "";
    return { spec, el, record, play, acts, desc, descs, partTip, rule, next, duel, recordText, nextHtml, descHtmlOf, trimHtmlOf };
  });

  return (s, open) => {
    const dueling = game.dueling() && !game.teaching();
    const last = game.lastStyle;
    let won = 0;
    for (const card of cards) {
      const { spec, el, record, play, acts, desc, descs, partTip, rule, next, duel, recordText, nextHtml, descHtmlOf, trimHtmlOf } = card;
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
      setShown(acts, !done || play !== null);
      setTitle(el, partTip || (done && spec.text ? spec.text : ""));
      const at = Math.min(tier, spec.tiers.length);
      const trimmed = !done && weighIn(s, spec.tiers[at].cls).trimmed;
      setShown(desc, !done && descs[at] !== "");
      setHtmlOf(desc, at, descHtmlOf);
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

/** Lists the Arena point balance, base rule, abilities, and opponents with inline rules and demos. */
export function duelsView(game: Game): View {
  const root = h("div", "arena-build");
  const demos = createDemos(game);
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
  const updateBase = baseRuleBar(root, demos);
  const updateAbilities = abilities(game, root, demos);
  const updateFoes = foes(game, root, demos);
  return {
    root,
    update: (s) => {
      const open = arenaOpen(s);
      updateHead(s, open);
      updateBase(s);
      updateAbilities(s, open);
      updateFoes(s, open);
      demos.sync();
    },
  };
}
