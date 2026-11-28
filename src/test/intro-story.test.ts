import { describe, expect, it } from "vitest";
import { INTRO_CARDS, INTRO_TOTAL_MS, INTRO_WORD_MS, INTRO_FADE_MS, OpeningSequence, resolveIntroCards, SHOW_INTRO } from "@/lib/intro-story";
import { createSampleGameConfig } from "@/lib/game-config";
import { isGameStateMessage } from "@/lib/game-realtime";
import { getRunDurationMs, RunnerSimulation, START_COUNTDOWN_MS, TARGET_GAME_DURATION_MS } from "@/lib/runner-engine";

describe("opening story", () => {
  it("uses five readable cards lasting 31.5 seconds with the configured wedding date and names", () => {
    expect(SHOW_INTRO).toBe(true);
    expect(INTRO_CARDS.map((card) => card.durationMs)).toEqual([6000, 6500, 7000, 6000, 6000]);
    expect(INTRO_TOTAL_MS).toBe(31_500);
    const cards = resolveIntroCards({ ...createSampleGameConfig(), weddingDate: "2026-12-02", groomName: "Yuvraj", brideName: "Prakriti" });
    expect(cards[0]?.hinglish).toBe("2 December 2026. Shubh muhurat, bas kuch minutes door.");
    expect(cards[4]?.english).toBe("Will Yuvraj and Prakriti make it on time?");
  });

  it("holds every completed card for at least 4.5 seconds before fading", () => {
    for (const card of resolveIntroCards(createSampleGameConfig())) {
      const typeOnMs = (card.hinglish.split(" ").length - 1) * INTRO_WORD_MS;
      expect(card.durationMs - typeOnMs - INTRO_FADE_MS).toBeGreaterThanOrEqual(4500);
    }
  });

  it("runs before a full three-second countdown with no progress, quiz, or jumps", () => {
    const game = new RunnerSimulation("1234", createSampleGameConfig(), true);
    const opening = new OpeningSequence(0);
    for (let now = 0; now < INTRO_TOTAL_MS; now += 50) {
      expect(opening.phase(now)).toBe("intro");
      expect(opening.advance(game, now, 50)).toBeNull();
      opening.jump(game, "bride", now);
      opening.jump(game, "groom", now);
      expect(opening.answer(game, "bride", "first-meeting", 3, now)).toBe(false);
    }
    expect(game.state.status).toBe("intro");
    expect(isGameStateMessage(game.getGameState())).toBe(true);
    expect(game.state.bride.progress).toBe(0);
    expect(game.state.groom.progress).toBe(0);
    expect(game.state.bride.jumpRemainingMs).toBe(0);
    expect(game.state.groom.jumpRemainingMs).toBe(0);
    expect(game.state.quiz).toBeNull();
    expect(game.state.score).toBe(0);
    expect(opening.phase(INTRO_TOTAL_MS)).toBe("countdown");
    expect(opening.advance(game, INTRO_TOTAL_MS + START_COUNTDOWN_MS - 1, 50)).toBeNull();
    expect(game.state.bride.progress).toBe(0);
    opening.advance(game, INTRO_TOTAL_MS + START_COUNTDOWN_MS, 50);
    expect(opening.phase(INTRO_TOTAL_MS + START_COUNTDOWN_MS)).toBe("running");
    expect(game.state.status).toBe("playing");
    expect(game.state.bride.progress).toBeGreaterThan(0);
  });

  it("skips directly to a fresh countdown and then resumes playing", () => {
    const game = new RunnerSimulation("2345", createSampleGameConfig());
    const opening = new OpeningSequence(0);
    opening.advance(game, 1000, 50);
    opening.skip(1000);
    expect(opening.phase(1000)).toBe("countdown");
    expect(opening.countdownElapsed(1000)).toBe(0);
    opening.advance(game, 2000, 50);
    opening.jump(game, "bride", 2000);
    expect(game.state.bride.progress).toBe(0);
    expect(game.state.bride.jumpRemainingMs).toBe(0);
    opening.skip(2000); // Repeated skip must not shorten or reset the countdown.
    expect(opening.phase(4000)).toBe("running");
    opening.advance(game, 4000, 50);
    expect(game.state.status).toBe("playing");
    opening.jump(game, "bride", 4000);
    expect(game.state.bride.jumpRemainingMs).toBeGreaterThan(0);
  });

  it("can disable the story without altering the game budget", () => {
    expect(new OpeningSequence(0, false).phase(0)).toBe("countdown");
    expect(new OpeningSequence(0, false).phase(3000)).toBe("running");
    expect(TARGET_GAME_DURATION_MS).toBe(150_000);
    expect(getRunDurationMs(4)).toBe(72_000);
  });
});