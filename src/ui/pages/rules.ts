import { ASPECTS, BROOD, DUEL_RULE, DUEL_RULE_DROPS, LAWS, type Lesson, OPPONENTS, type OpponentSpec, TRIM_RULE } from "../../config";
import { gateMet, weighIn } from "../../game/arena";
import type { State } from "../../game/state";
import type { Game } from "../contract";
import { button, h, put, setOff, setShown, setText } from "../dom";
import { ICON, emblemSvg, foeTokens } from "../format";
import { type View, section } from "../kit";

/** Returns the header line of a lesson: its name and its setup. */
function setupText(name: string, l: Lesson): string {
  const parts: string[] = [];
  if (l.brood) parts.push(`+${l.brood} root heads`);
  if (l.regrowth.kind === "const") parts.push(`regrowth ${l.regrowth.c}`);
  parts.push(`start counter ${l.start}`);
  return `${name}: ${parts.join(", ")}`;
}

interface Row {
  el: HTMLElement;
  play: HTMLButtonElement | null;
  note: HTMLElement;
  shown: (s: State) => boolean;
}

/** Lists the base rule and each revealed rule with its lesson, grouped by kind. */
export function rulesView(game: Game): View & { count: (s: State) => number } {
  const root = h("div", "arena-rules");
  let on: HTMLButtonElement | null = null;
  const add = (box: HTMLElement, icon: string, name: string, text: string, lesson: Lesson | null, foe: OpponentSpec, shown: (s: State) => boolean): Row => {
    const note = h("div", "note", text);
    note.hidden = text === "";
    const head = h("div", "stack-head");
    head.innerHTML = `<span class="name">${name}</span>${icon}`;
    const el = put(h("div", "row stack"), put(h("div", "grow"), head, note));
    box.append(el);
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
  /** Opponents with a rule of their own; a modifier with the same sign shares its row. */
  const taught = OPPONENTS.filter((o) => o.lesson && o.text);
  const aspectShown = (s: State, i: number): boolean => s.arena.aspects[i] || gateMet(s, ASPECTS[i].gate);
  const base = section(root, "Duel").box;
  const regrowth = section(root, "Regrowth").box;
  const start = section(root, "Start counter").box;
  const modifier = section(root, "Modifier").box;
  const foes = section(root, "Opponents").box;
  const rows = [
    add(base, "", "Base rule", DUEL_RULE, plain.lesson!, plain, () => true),
    add(base, ICON.limit, "Size limit", TRIM_RULE, null, plain, trims),
    ...LAWS.map((l, i) => add(regrowth, "", `Regrowth ${l.label}`, "", l.lesson!, plain, (s) => s.arena.laws[i] || gateMet(s, l.gate))),
    add(start, "", BROOD.name, BROOD.text, BROOD.lesson, plain, (s) => s.arena.brood || gateMet(s, BROOD.gate)),
    ...ASPECTS.flatMap((a, i) => (taught.some((o) => o.glyph === a.glyph) ? [] : [add(modifier, emblemSvg(a.glyph, "g charm"), a.name, a.text, a.lesson, plain, (s) => aspectShown(s, i))])),
    ...taught.map((o) => {
      const i = ASPECTS.findIndex((a) => a.glyph === o.glyph);
      const icon = i < 0 ? foeTokens(o) : `${foeTokens(o)}<span class="kind">Opponent and modifier</span>`;
      return add(foes, icon, o.name, o.text!, o.lesson!, o, (s) => gateMet(s, o.gate) || (i >= 0 && aspectShown(s, i)));
    }),
  ];
  const boxes = [base, regrowth, start, modifier, foes].map((box) => ({ box, rows: rows.filter((r) => box.contains(r.el)) }));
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
      for (const b of boxes) setShown(b.box, b.rows.some((r) => !r.el.hidden));
    },
  };
}
