import { COLLAPSE, PERKS, VERSE } from "../../config";
import { earnedPerk } from "../../game/arena";
import { challengesUnlocked, has, hasFunction, inVerse, milestone, tier2Speed } from "../../game/rules";
import type { State } from "../../game/state";
import { autoPaused, autoSpeed, automationFactor, doublerSpeedFactor, hasVerseUpgrade, orbMult } from "../../game/verse";
import { OmegaNum } from "../../math/hyper";
import type { Game } from "../contract";
import { bindHtml, h, setHtmlOf, setShown, setTitle } from "../dom";
import { prose, shortText, speedHtml } from "../format";
import { type View, faint, line, liveTip, section, setToggle, toggle } from "../kit";
import { autoprestigersView } from "./autoprestigers";

const TIER_3 = 12;
const AUTOBUYERS = 1.5;
const TIER_2: readonly { key: "autoMax" | "autoMarkup"; name: string; upgrade: number; milestone?: number; hint: (challenges: boolean, idle: boolean) => string }[] = [
  {
    key: "autoMax", name: "Max All", upgrade: 2, milestone: AUTOBUYERS,
    hint: (challenges) => `The autobuyer buys missing autoclickers first, then Factors, then more autoclickers. Below ψ(Ω), purchases pause once OP reaches the Factor Shift cost${challenges ? " or Challenge goal" : ""}.`,
  },
  {
    key: "autoMarkup", name: "Markup", upgrade: 3,
    hint: (challenges, idle) => {
      const high = `Automatic Markup starts at ψ(Ω)${challenges ? ", except in Challenge 1" : ""}.`;
      return idle ? `${high} It can start earlier if the Tier 1 multiplier falls to $${COLLAPSE.idleTier1}$ or less${challenges ? ", except in Challenge 8" : ""}.` : high;
    },
  },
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
      setTitle(row.el, spec.hint(challengesUnlocked(s), idle));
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
      const factors: string[] = [];
      for (const id of [103, 113, 114, 115] as const) {
        if (hasFunction(s, id) && (id !== 114 || hasFunction(s, 113))) factors.push(`Function ${id} ×${VERSE.autoBoosts[id]}`);
      }
      if (s.verse.orbs[0]) factors.push(`Energy Orbs ×${shortText(orbMult(s))}`);
      if (hasVerseUpgrade(s, 3)) factors.push(`Upgrade 3 ×${shortText(automationFactor(s))}`);
      if (i === 1 && hasFunction(s, 111)) factors.push(`Function 111 ×${shortText(doublerSpeedFactor(s))}`);
      const speed = factors.length ? `The base rate is one purchase per second (${factors.join(", ")}).\n` : "";
      return `${speed}At ${shortText(AUTO_PAY)} Incrementy, purchases still require the full cost but preserve Incrementy. At ${shortText(AUTO_LIMIT)}, all three autobuyers pause.`;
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
