import { PERKS } from "../config";
import * as act from "../game/actions";
import * as arena from "../game/arena";
import { canMarkup, spentBoosters } from "../game/rules";
import { State, exportSave, fresh, importSave, save } from "../game/state";
import type { Style } from "../math/battle";
import { Game, TAB, Ui } from "../ui/ui";
import type { DuelShow } from "../view/duel";
import type { Fx } from "../view/fx";
import type { HydraView } from "../view/hydra";

/** Applies player commands to the state and triggers their visual feedback. */
export class Controller implements Game {
  dirty = true;
  lastStyle: Style = "hercules";
  ui!: Ui;
  duelShow!: DuelShow;

  constructor(
    public s: State,
    private readonly view: HydraView,
    private readonly fx: Fx,
  ) {}

  applyTheme = (): void => {
    document.documentElement.dataset.theme = this.s.settings.dark ? "dark" : "light";
    this.view.setTheme(this.s.settings.dark);
    this.duelShow.setTheme(this.s.settings.dark);
  };

  fit = (): void => {
    const v = this.ui.viewport();
    if (!this.duelShow.active) return this.view.setViewport(v.x, v.y, v.w, v.h);
    const top = Math.min(v.y + v.h * 0.5, Math.max(v.y, this.ui.duel.root.getBoundingClientRect().bottom));
    this.view.setViewport(v.x, top, v.w - 150, v.y + v.h - top);
  };

  private popHydra(): void {
    const target = this.ui.opTarget();
    const view = this.view;
    view.collectHeads();
    const sparks = view.popCount > 40 ? 1 : 2;
    for (let i = 0; i < view.popCount; i++) this.fx.pop(view.popX[i], view.popY[i], 22, view.popTint[i], target.x, target.y, sparks);
  }

  private reload(next: State): void {
    this.s = next;
    this.applyTheme();
    this.dirty = true;
  }

  successor = (): void => {
    if (act.successor(this.s, true)) this.view.kick(0.5);
  };

  maximize = (): void => {
    if (act.maximize(this.s)) this.view.kick(1.2);
  };

  markup = (): void => {
    if (!canMarkup(this.s)) return;
    const first = !this.s.markupUnlocked;
    if (!this.duelShow.active) this.popHydra();
    act.markup(this.s);
    this.dirty = true;
    if (first) this.ui.showTab(TAB.markup);
  };

  maxAll = (): void => act.maxAll(this.s);
  buySucc = (): void => void act.buySucc(this.s);
  buyLim = (): void => void act.buyLim(this.s);
  buyFactor = (i: number): void => void act.buyFactor(this.s, i);

  shift = (): void => {
    const boosted = this.s.boostUnlocked;
    if (!act.factorShift(this.s)) return;
    this.dirty = true;
    const first = !boosted && this.s.boostUnlocked;
    this.ui.toast(first ? "Factor Boost 1" : `Factor Shift ${this.s.shifts}`);
    if (first) this.ui.showTab(TAB.boosters);
  };

  boost = (): void => {
    if (!act.factorBoost(this.s)) return;
    this.dirty = true;
    this.ui.toast(`Factor Boost ${this.s.boosts}`);
  };

  refund = (): void => {
    if (spentBoosters(this.s) > 0) act.refund(this.s);
  };

  upgrade = (u: number): void => void act.buyUpgrade(this.s, u);
  buyIncrementy = (i: number): void => void act.buyIncrementy(this.s, i);
  maxIncrementy = (): void => act.maxIncrementy(this.s);

  manifold = (): void => {
    if (act.manifold(this.s)) this.ui.toast(`Manifold ${this.s.manifolds}`);
  };

  enter = (c: number): void => void act.enterChallenge(this.s, c);
  exit = (): void => void act.exitChallenge(this.s);

  complete = (): void => {
    const c = this.s.challenge;
    if (act.completeChallenge(this.s)) this.ui.toast(`Challenge ${c} · ${this.s.completions[c - 1]}/3`);
  };

  duel = (style: Style): void => {
    if (this.duelShow.active) return;
    const result = arena.fight(this.s, style);
    if (!result) return;
    this.lastStyle = style;
    for (const p of result.perks) this.ui.toast(`◆ ${PERKS[p].name}`);
    if (this.s.settings.duelAnimation) {
      this.duelShow.start(this.s, result, () => {
        this.dirty = true;
        this.fit();
      });
      this.fit();
      return;
    }
    const foe = arena.opponent(style);
    const won = result.after > result.before ? ` · +${result.laurels} Laurel${result.laurels === 1 ? "" : "s"}` : "";
    this.ui.toast(`${foe.name} ${result.after}/${foe.tiers.length}${won}`);
  };

  buyRegrowth = (): void => void arena.buyRegrowth(this.s);
  pickRegrowth = (rank: number): void => void arena.pickRegrowth(this.s, rank);
  buyRage = (): void => void arena.buyRage(this.s);
  buyVigor = (): void => void arena.buyVigor(this.s);

  toggleTheme = (): void => {
    this.s.settings.dark = !this.s.settings.dark;
    this.applyTheme();
  };

  exportSave = (): string => exportSave(this.s);

  importSave = (text: string): boolean => {
    try {
      const next = importSave(text);
      next.lastTick = Date.now();
      this.reload(next);
      return true;
    } catch {
      return false;
    }
  };

  hardReset = (): void => {
    this.reload(fresh());
    save(this.s);
  };

  dueling = (): boolean => this.duelShow.active;
  toast = (text: string): void => this.ui.toast(text);
}
