import { PERKS, VERSE } from "../../config";
import { earnedPerk } from "../../game/arena";
import { has, hasFunction, inVerse, milestone, tier2Speed } from "../../game/rules";
import type { State } from "../../game/state";
import { autoPaused, autoSpeed, automationMult, doublerSpeedFactor } from "../../game/verse";
import { OmegaNum } from "../../math/hyper";
import type { Game } from "../contract";
import { bindHtml, h, setHtmlOf, setShown, setTitle } from "../dom";
import { prose, shortText, speedHtml } from "../format";
import { type View, faint, line, liveTip, section, setToggle, toggle } from "../kit";
import { autoprestigersView } from "./autoprestigers";

const TIER_3 = 12;
const AUTOBUYERS = 1.5;
const TIER_2: readonly { key: "autoMax" | "autoMarkup"; name: string; upgrade: number; milestone?: number; hint: string; idle: string }[] = [
  { key: "autoMax", name: "Max All", upgrade: 2, milestone: AUTOBUYERS, hint: "Acts only if you cannot Factor Shift or complete the Challenge, or past ψ(Ω)", idle: "" },
  { key: "autoMarkup", name: "Markup", upgrade: 3, hint: "Acts past ψ(Ω), outside Challenge 1", idle: "Acts past ψ(Ω), outside Challenge 1. Below it, acts when Tier 1 is ×0.01 or less, outside Challenge 8." },
];
const VERSE_AUTOS = ["Power", "Doubler", "Multiplier"];
const AUTO_LIMIT = new OmegaNum(VERSE.autoStop);
const AUTO_PAY = new OmegaNum(VERSE.payBelow);
const AUTO_PERKS = ["autoMarkup", "autoShift"] as const;

/** An automation view that also counts its revealed rows. */
export interface Automation extends View {
  count(s: State): number;
}

function perkRows(game: Game, root: HTMLElement): (s: State) => number {
  const perks = section(root, "Perks");
  const rows = AUTO_PERKS.map((id) => {
    const sw = toggle(() => game.togglePerk(id));
    const row = line(perks.box, PERKS[id].name, sw);
    row.value.classList.add("hint");
    bindHtml(row.value, () => prose(PERKS[id].text));
    return { id, sw, row };
  });
  return (s) => {
    let shown = 0;
    for (const { id, sw, row } of rows) {
      const on = !inVerse(s) && earnedPerk(s, id);
      setShown(row.el, on);
      if (!on) continue;
      shown++;
      setToggle(sw, s.settings.perks[id]);
    }
    setShown(perks.box, shown > 0);
    return shown;
  };
}

function tier2Rows(game: Game, root: HTMLElement): (s: State) => number {
  const tier2 = section(root, "Tier 2");
  const rows = TIER_2.map((spec) => {
    const sw = toggle(() => game.toggle(spec.key));
    return { spec, sw, row: faint(line(tier2.box, spec.name, sw)) };
  });
  return (s) => {
    let shown = 0;
    const speed = tier2Speed(s);
    const idle = milestone(s, AUTOBUYERS);
    for (const { spec, sw, row } of rows) {
      const on = !inVerse(s) && (has(s, spec.upgrade) || (spec.milestone !== undefined && milestone(s, spec.milestone)));
      setShown(row.el, on);
      if (!on) continue;
      shown++;
      setHtmlOf(row.value, speed, speedHtml);
      setToggle(sw, s[spec.key]);
      setTitle(row.el, idle && spec.idle ? spec.idle : spec.hint);
    }
    setShown(tier2.box, shown > 0);
    return shown;
  };
}

function verseRows(game: Game, root: HTMLElement): (s: State) => number {
  const autos = section(root, "Incrementy");
  const rows = VERSE_AUTOS.map((name, i) => {
    const sw = toggle(() => game.toggleVerseAuto(i));
    const row = faint(line(autos.box, name, sw));
    liveTip(row.el, (s) => {
      const bonus = i === 1 && hasFunction(s, 111) ? ` × ${shortText(doublerSpeedFactor(s))} from Function 111` : "";
      return `Rate when active = 1 purchase/s × Function, Orb and Incrementyverse bonuses = ${shortText(automationMult(s))}/s${bonus}.\nPurchases require enough Incrementy for the next level. Autobuyers stop spending at ${shortText(AUTO_PAY)} Incrementy and pause at ${shortText(AUTO_LIMIT)}.`;
    });
    const rate = row.value.appendChild(h("span"));
    const paused = row.value.appendChild(h("span", "", "Paused"));
    return { sw, row, rate, paused };
  });
  return (s) => {
    let shown = 0;
    const paused = inVerse(s) && autoPaused(s);
    for (let i = 0; i < rows.length; i++) {
      const on = inVerse(s) && hasFunction(s, VERSE.autoFunctions[i]);
      setShown(rows[i].row.el, on);
      if (!on) continue;
      shown++;
      const stopped = paused && s.verse.auto[i];
      setShown(rows[i].paused, stopped);
      setShown(rows[i].rate, !stopped);
      if (!stopped) setHtmlOf(rows[i].rate, autoSpeed(s, i), speedHtml);
      setToggle(rows[i].sw, s.verse.auto[i]);
    }
    setShown(autos.box, shown > 0);
    return shown;
  };
}

/** Creates the Automation menu: every autobuyer and automatic reset by layer. */
export function automationView(game: Game): Automation {
  const root = h("div", "automation");
  const perks = perkRows(game, root);
  const tier2 = tier2Rows(game, root);
  const tier3 = autoprestigersView(game);
  root.append(tier3.root);
  const verse = verseRows(game, root);
  const tier3Open = (s: State): boolean => !inVerse(s) && milestone(s, TIER_3);
  const count = (s: State): number => perks(s) + tier2(s) + (tier3Open(s) ? 1 : 0) + verse(s);
  return {
    root,
    count,
    update: (s) => {
      count(s);
      const open = tier3Open(s);
      setShown(tier3.root, open);
      if (open) tier3.update(s);
    },
  };
}
