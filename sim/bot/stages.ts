import Decimal from "break_eternity.js";
import { ASPECTS, CORE, GIFT, LAWS, OPPONENTS, STEADY } from "../../src/config";
import { nextPuzzle } from "../../src/game/puzzles";
import { singLevel } from "../../src/game/rules";
import { type State, fresh } from "../../src/game/state";

export const STAGES = ["start", "boosts", "collapse", "singularity", "omega", "verse"] as const;
export type Stage = (typeof STAGES)[number];

const MAIN = [4, 8, 2, 3, 1, 6, 5, 7, 11];
/** Singularity at the portal: Manifolds at their cap, Dark Manifolds from e1e100 decrementy. */
const PORTAL = { manifolds: 398, dm: 157, nw: 143, darkManifolds: 1e100 };

function veteran(s: State): void {
  s.markupUnlocked = true;
  s.boostUnlocked = true;
  s.dynamicUnlocked = true;
  s.best.shifts = 7;
  s.best.markups = 1000;
  s.clicksLeft = CORE.manualClicks;
}

/** Wins regular tiers up to Heracles' count and buys core regular abilities within earned Laurels. */
function seasoned(s: State, heracles: number, psi: boolean): void {
  const a = s.arena;
  for (const o of OPPONENTS) a.tiers[o.id] = o.id === "heracles" ? Math.min(heracles, o.tiers.length) : o.tiers.length;
  a.steady = STEADY.length - 1;
  a.laws = LAWS.map(() => true);
  a.pick = STEADY.length;
  a.brood = true;
  a.aspects = ASPECTS.map((x) => psi || !x.gate.psi);
  a.worn = 0;
  a.gift = GIFT.findIndex((g) => g.gate.psi) - 2;
  a.giftPick = a.gift;
  a.giftMode = "rage";
}

/** Builds a plausible save at the entry of a layer, for playing that layer directly; past the start, every puzzle its progress opens is solved. */
export function stage(name: Stage): State {
  const s = build(name);
  if (name === "start") return s;
  for (let p = nextPuzzle(s); p; p = nextPuzzle(s)) s.puzzles.push(p.id);
  return s;
}

function build(name: Stage): State {
  const s = fresh();
  if (name === "start") return s;
  veteran(s);
  seasoned(s, name === "boosts" ? 9 : name === "collapse" ? 12 : 14, name !== "boosts");
  if (name === "boosts") {
    s.boosts = 12;
    s.upgrades = [...MAIN];
    s.completions = [3, 2, 0, 0, 0, 0, 0, 0];
    return s;
  }
  if (name === "collapse") {
    s.boosts = 25;
    s.upgrades = [...MAIN, 12, 9, 10, 13, 14, 15];
    s.completions = [3, 3, 3, 3, 3, 3, 3, 1];
    s.manifolds = 12;
    s.iups = [6, 9, 3, 1, 1, 1, 1, 1, 0];
    return s;
  }
  s.upgrades = name === "singularity" ? [4, 8, 12, 16, 20] : [4, 8, 12, 16, 20, 24];
  s.manifolds = 40;
  s.iups = [9, 12, 5, 1, 1, 1, 1, 1, 1];
  const c = s.collapse;
  c.unlocked = true;
  c.least = 1;
  c.points = [new Decimal(1e7), new Decimal(1e7), new Decimal(1e7)];
  c.power = [new Decimal(1e60), new Decimal(1e60), new Decimal(1e60)];
  c.aups = [1, 2, 3, 4, 5, 6, 7, 8];
  c.omega = new Decimal(2e20);
  c.mostOnce = new Decimal(1e5);
  c.shiftAuto = 2000;
  c.boostAuto = 2000;
  s.dark.manifolds = 1e7;
  s.dark.ups = [3, 1, 2];
  if (name === "singularity") return s;
  c.bestFbps = 1e9;
  s.sing.nw = 20;
  s.sing.most = 21;
  s.sing.bought = [11, 22, 31, 32, 42, 51];
  s.sing.ever = [11, 22, 31, 32, 42, 51];
  s.manifolds = 120;
  if (name === "omega") return s;
  s.records.rows = [1, 2, 3, 4, 5, 6, 7, 8, 9];
  s.records.achievements = Array.from({ length: 90 }, (_, i) => i + 1);
  s.sing.bought.push(41);
  s.sing.ever.push(41);
  s.bestIncrementy = new Decimal("1e540");
  portal(s);
  return s;
}

/** Sets the Singularity levels a player holds at the portal, past the level 616 achievement. */
function portal(s: State): void {
  s.manifolds = PORTAL.manifolds;
  s.sing.m = PORTAL.manifolds;
  s.sing.dm = PORTAL.dm;
  s.sing.nw = PORTAL.nw;
  s.sing.most = singLevel(s);
  s.dark.manifolds = PORTAL.darkManifolds;
}
