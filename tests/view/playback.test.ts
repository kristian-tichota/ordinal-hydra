import { describe, expect, it } from "vitest";
import { DUEL_LEVELS, VIEW } from "../../src/config";
import { BLOWS, FINISH, HOLD, Playback } from "../../src/view/playback";

function blowLength(play: Playback, easing = false): number {
  let ms = 0;
  while (!play.blowOver(easing)) {
    play.advance(0.001);
    ms++;
  }
  return ms;
}

describe("duel playback", () => {
  it("lands each blow once, past half of its gap", () => {
    const play = new Playback();
    play.start(false);
    const start = DUEL_LEVELS[0].startMs;
    play.advance((start * 0.5) / 1000);
    expect(play.strikes()).toBe(false);
    play.advance((start * 0.1) / 1000);
    expect(play.strikes()).toBe(true);
    expect(play.strikes()).toBe(false);
  });

  it("holds opening blows at deliberate speed, accelerates within a level, and eases when winding down", () => {
    const play = new Playback();
    play.start(false);
    const first = blowLength(play);
    const second = blowLength(play);
    const third = blowLength(play);
    expect(first).toBeCloseTo(DUEL_LEVELS[0].startMs, -1);
    expect(second).toBeCloseTo(DUEL_LEVELS[0].startMs, -1);
    expect(third).toBeLessThan(second);
    for (let i = 0; i < 12 && play.level === 1; i++) blowLength(play);
    expect(play.beatMs).toBeLessThan(DUEL_LEVELS[0].startMs);
    while (!play.blowOver(true)) play.advance(0.001);
    const eased = play.beatMs;
    for (let i = 0; i < 20; i++) blowLength(play, true);
    expect(play.beatMs).toBeGreaterThanOrEqual(eased);
  });

  it("escalates cleanly through all five discrete levels and caps at duelMaxMs", () => {
    const play = new Playback();
    play.start(false);
    const seen = [play.level];
    while (!play.spent) {
      blowLength(play);
      if (play.consumeLevelUp()) seen.push(play.level);
    }
    expect(seen).toEqual([1, 2, 3, 4, 5]);
    expect(play.spent).toBe(true);
  });

  it("speeds up on first hurry, escalates on further hurries, and stalls cleanly", () => {
    const play = new Playback();
    play.start(false);
    expect(play.literal).toBe(true);
    play.hurry();
    expect([play.level, play.literal, play.beatMs]).toEqual([1, false, DUEL_LEVELS[0].minMs]);
    play.hurry();
    expect([play.level, play.consumeLevelUp(), play.beatMs]).toEqual([2, true, DUEL_LEVELS[1].minMs]);
    play.hurry();
    play.hurry();
    play.hurry();
    play.hurry();
    expect(play.level).toBe(5);

    play.start(false);
    play.stalled = true;
    play.advance(2);
    expect([play.strikes(), play.level]).toEqual([false, 1]);
    play.stalled = false;
    play.advance((DUEL_LEVELS[0].startMs * 0.6) / 1000);
    expect(play.strikes()).toBe(true);
  });

  it("skips the finish for a killed hydra and holds the result", () => {
    const play = new Playback();
    play.start(false);
    play.finish(true);
    expect(play.phase).toBe(FINISH);
    expect(play.clock).toBe(VIEW.duelFinishMs);
    play.hold();
    expect(play.phase).toBe(HOLD);
    expect(play.held).toBe(false);
    play.endHold();
    expect(play.held).toBe(true);
    play.start(true);
    expect(play.phase).toBe(FINISH);
    play.start(false);
    expect(play.phase).toBe(BLOWS);
  });
});
