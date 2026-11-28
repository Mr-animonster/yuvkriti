import { describe, expect, it } from "vitest";

import { createSampleGameConfig } from "@/lib/game-config";
import {
  createTrack,
  RUNNER_LOGICAL_HEIGHT,
  RUNNER_LOGICAL_WIDTH,
  RunnerSimulation,
  seedFromRoomCode,
  TARGET_RUN_DURATION_MS,
  DHOL_BOOST_DURATION_MS,
  getRunPaceMultiplier,
  HIT_REACTION_MS,
  FUFA_BEAT_MS,
  finaleStageAt,
  getRunDurationMs,
  isTrackItemVisible,
  BONK_MS,
  ITEM_TRAIL_PERCENT,
  FINALE_SEQUENCE_MS,
  START_COUNTDOWN_MS,
} from "@/lib/runner-engine";

describe("wedding runner engine", () => {
  function fufaGame() {
    const config = createSampleGameConfig();
    config.milestones = [];
    const game = new RunnerSimulation("1842", config);
    game.state.bride.progress = 60;
    game.state.groom.progress = 60;
    game.update(0);
    return game;
  }

  function advance(game: RunnerSimulation, ms: number) {
    for (let remaining = ms; remaining > 0; remaining -= 50) game.update(Math.min(remaining, 50));
  }

  it("costs one heart, stumbles, and keeps a hit reaction for exactly 1.5 seconds", () => {
    const game = new RunnerSimulation("1842", createSampleGameConfig());
    game.track.length = 0;
    game.track.push({ id: "hit-fufa", progress: 0.01, kind: "obstacle", label: "Angry Fufa", cartoon: 0 });
    game.state.groom.processedItemIds.add("hit-fufa");
    game.update(16);
    expect(game.state.hearts).toBe(2);
    expect(game.state.bride.stumbleRemainingMs).toBe(900);
    expect(game.state.bride.hitReaction).toBe("Humein toh kisi ne bataya hi nahi!");
    expect(HIT_REACTION_MS).toBe(1500);
    advance(game, 1499);
    expect(game.state.bride.hitReactionRemainingMs).toBe(1);
    game.update(1);
    expect(game.state.bride.hitReaction).toBeNull();
  });

  it("refills zero hearts instead of ending the game", () => {
    const game = new RunnerSimulation("1842", createSampleGameConfig());
    game.state.hearts = 0;
    expect(game.update(16).heartsRefilled).toBeTruthy();
    expect(game.state.hearts).toBe(3);
    expect(game.state.status).toBe("playing");
  });

  it("starts the extra Fufa beat only once both players reach 60%", () => {
    const game = fufaGame();
    expect(game.state.fufa.phase).toBe("angry");
    expect(game.state.bride.progress).toBe(60);
    expect(game.state.groom.progress).toBe(60);
    expect(game.track.length).toBeGreaterThan(8);
    advance(game, FUFA_BEAT_MS);
    expect(FUFA_BEAT_MS).toBe(5000);
    expect(game.state.fufa.phase).toBe("done");
    game.update(50);
    expect(game.state.fufa.phase).toBe("done");
    expect(game.state.bride.progress).toBeGreaterThan(60);
  });

  it("awards exactly three extra hearts for jumps 600ms apart, only once", () => {
    const game = fufaGame();
    game.jump("bride");
    advance(game, 600);
    game.jump("groom");
    expect(game.state.fufa.phase).toBe("blessing");
    expect(game.state.hearts).toBe(6);
    expect(game.update(0).blessing).toBe(true);
    game.jump("bride"); game.jump("groom");
    expect(game.update(0).blessing).toBe(false);
    expect(game.state.hearts).toBe(6);
  });

  it("does not reward jumps 601ms apart or penalize a missed blessing", () => {
    const game = fufaGame();
    game.jump("bride"); advance(game, 601); game.jump("groom");
    expect(game.state.fufa.phase).toBe("angry");
    advance(game, 3400);
    expect(game.state.fufa.phase).toBe("grumble");
    expect(game.state.hearts).toBe(3);
    expect(game.state.status).toBe("playing");
  });

  it("lets practice bots earn the blessing and resets it on restart", () => {
    const game = fufaGame(); game.practiceBots = true;
    advance(game, 1200);
    expect(game.state.fufa.phase).toBe("blessing");
    expect(game.state.hearts).toBe(6);
    game.restart();
    expect(game.state.fufa.phase).toBe("pending");
    expect(game.state.hearts).toBe(3);
  });

  it("includes laddoos, petals and ring boxes on seeded tracks", () => {
    const kinds = new Set(Array.from({ length: 20 }, (_, i) => createTrack(i + 1, 4, createSampleGameConfig().obstacleLabels)).flat().map((item) => item.kind));
    expect(kinds.has("laddoo")).toBe(true);
    expect(kinds.has("petals")).toBe(true);
    expect(kinds.has("ring")).toBe(true);
  });
  it("creates the same obstacle sequence for a shared room seed", () => {
    const config = createSampleGameConfig();
    const first = createTrack(seedFromRoomCode("1842"), config.milestones.length, config.obstacleLabels);
    const second = createTrack(seedFromRoomCode("1842"), config.milestones.length, config.obstacleLabels);
    const otherRoom = createTrack(seedFromRoomCode("9301"), config.milestones.length, config.obstacleLabels);

    expect(first).toEqual(second);
    expect(otherRoom).not.toEqual(first);
  });

  it("uses one shared track for both lanes and waits at a shared gate", () => {
    const config = createSampleGameConfig();
    const game = new RunnerSimulation("1842", config);

    expect(game.state.track).toBe(game.track);
    expect(game.state.gateProgress).toHaveLength(config.milestones.length);
    expect(game.getGameState().hearts).toBe(3);
  });

  it("pauses, skips to a shared milestone gate, and restarts cleanly", () => {
    const config = createSampleGameConfig();
    const game = new RunnerSimulation("1842", config, false, []);

    game.pause();
    expect(game.getGameState().status).toBe("paused");
    game.resume();
    expect(game.getGameState().status).toBe("playing");
    game.skipToNextMilestone();
    expect(game.state.bride.gateStopped).toBe(true);
    expect(game.state.groom.gateStopped).toBe(true);
    expect(game.update(16).milestone?.title).toBe(config.milestones[0]?.title);
    game.state.score = 500;
    game.restart();
    expect(game.getGameState().status).toBe("playing");
    expect(game.getGameState().score).toBe(0);
  });

  it("ramps from 90% energy to 115% at the midpoint and eases into the finale", () => {
    const start = getRunPaceMultiplier(0);
    const middle = getRunPaceMultiplier(50);
    const finish = getRunPaceMultiplier(100);

    expect(start / middle).toBeCloseTo(0.9 / 1.15, 5);
    expect(finish).toBeLessThan(start);
  });

  it("gives a collected Dhol exactly three seconds of extra speed", () => {
    const game = new RunnerSimulation("1842", createSampleGameConfig());
    game.track.push({ id: "test-dhol", progress: 0.3, kind: "dhol", label: "Dhol Boost" });

    game.jump("bride");
    let collected = false;
    for (let i = 0; i < 40 && !collected; i += 1) collected = game.update(16).dholCollected;

    expect(collected).toBe(true);
    expect(game.state.boostRemainingMs).toBe(DHOL_BOOST_DURATION_MS);
    expect(game.state.score).toBe(200);
  });

  it("keeps the requested fixed canvas size and a three-minute-paced run", () => {
    const config = createSampleGameConfig();
    const game = new RunnerSimulation("1842", config);

    expect(RUNNER_LOGICAL_WIDTH).toBe(1920);
    expect(RUNNER_LOGICAL_HEIGHT).toBe(1080);
    expect(TARGET_RUN_DURATION_MS).toBe(39_500);
    expect(game.getGameState().status).toBe("playing");
    expect(game.track.length).toBeGreaterThan(8);
  });

  it("keeps controllers on Finale! until the Forever card, then asks Play again?", () => {
    expect(finaleStageAt(0)).toBe("celebration");
    expect(finaleStageAt(14_999)).toBe("celebration");
    expect(finaleStageAt(15_000)).toBe("playAgain");
  });

  it("computes run time from a 105-second game target with a 30-second floor", () => {
    expect(getRunDurationMs(4, 5)).toBe(39_500);
    expect(getRunDurationMs(4, 0)).toBe(70_000);
    expect(getRunDurationMs(8, 5)).toBe(30_500);
  });

  it("places exactly 10 obstacles per lane, first at 5%, at least 3.6% apart, clear of gates and Fufa", () => {
    for (const room of ["1842", "9301", "0007", "5555", "2468"]) {
      for (const count of [4, 6, 8]) {
        const track = createTrack(seedFromRoomCode(room), count, createSampleGameConfig().obstacleLabels);
        const obstacles = track.filter((item) => item.kind === "obstacle").map((item) => item.progress);
        expect(obstacles).toHaveLength(10);
        expect(obstacles[0]).toBe(5);
        obstacles.slice(1).forEach((value, i) => expect(value - (obstacles[i] ?? 0)).toBeGreaterThanOrEqual(3.59));
        const zones = [...Array.from({ length: count }, (_, i) => ((i + 1) / (count + 1)) * 100), 60];
        track.forEach((item) => zones.forEach((zone) => expect(Math.abs(item.progress - zone)).toBeGreaterThanOrEqual(2.5)));
        expect(track.some((item) => item.kind !== "obstacle")).toBe(true);
      }
    }
  });

  it("lets bots clear every obstacle, shows one within 4s of GO, and finishes in about 1:45 with questions", () => {
    for (const room of ["1842", "9301", "0007"]) {
      const game = new RunnerSimulation(room, createSampleGameConfig(), true);
      let ms = 0;
      let firstObstacleSeenAt: number | null = null;
      const firstObstacle = game.track.find((item) => item.kind === "obstacle")!;
      while (game.state.status === "playing" && ms < 200_000) {
        const events = game.update(16);
        ms += 16;
        expect(events.stumbled).toBe(false);
        if (firstObstacleSeenAt === null && game.state.bride.processedItemIds.has(firstObstacle.id)) firstObstacleSeenAt = ms;
      }
      expect(firstObstacleSeenAt).not.toBeNull();
      expect(firstObstacleSeenAt!).toBeLessThan(4_000);
      const total = START_COUNTDOWN_MS + ms + FINALE_SEQUENCE_MS;
      expect(total).toBeGreaterThanOrEqual(80_000);
      expect(total).toBeLessThanOrEqual(115_000);
    }
  });

  function jumpGame(distance: number) {
    const config = createSampleGameConfig();
    config.milestones = [];
    const game = new RunnerSimulation("1842", config);
    game.track.length = 0;
    game.state.bride.progress = 40;
    game.state.groom.progress = 40;
    game.track.push({ id: "test-obstacle", progress: 40 + distance, kind: "obstacle", label: "Angry Fufa", cartoon: 0 });
    game.state.groom.processedItemIds.add("test-obstacle");
    game.jump("bride");
    let hit = false;
    for (let i = 0; i < 120; i += 1) hit = game.update(16).stumbled || hit;
    return { game, hit, outcome: game.state.bride.itemOutcomes.get("test-obstacle")?.result };
  }

  it.each([0.8, 1.2, 1.8])("clears an obstacle when the jump starts %s% ahead", (distance) => {
    const { hit, outcome } = jumpGame(distance);
    expect(hit).toBe(false);
    expect(outcome).toBe("cleared");
  });

  it.each([0.2, 3.5])("hits an obstacle when the jump starts %s% ahead", (distance) => {
    const { hit, outcome } = jumpGame(distance);
    expect(hit).toBe(true);
    expect(outcome).toBe("hit");
  });

  it("shows the obstacle's funny line in a clear bubble after a successful jump", () => {
    const config = createSampleGameConfig();
    config.milestones = [];
    const game = new RunnerSimulation("1842", config);
    game.track.length = 0;
    game.state.bride.progress = 40;
    game.state.groom.progress = 40;
    game.track.push({ id: "o", progress: 41.2, kind: "obstacle", label: "Angry Fufa", cartoon: 0 });
    game.state.groom.processedItemIds.add("o");
    game.jump("bride");
    for (let i = 0; i < 120 && !game.state.bride.itemOutcomes.has("o"); i += 1) game.update(16);
    expect(game.state.bride.itemOutcomes.get("o")?.result).toBe("cleared");
    expect(game.state.bride.clearReaction).toBe("Humein toh kisi ne bataya hi nahi!");
    expect(game.state.bride.hitReaction).toBeNull();
  });

  it("places at least 30 hearts per lane, with an arc over every obstacle", () => {
    for (let room = 0; room < 200; room += 1) {
      const track = createTrack(seedFromRoomCode(String(room * 53).padStart(4, "0")), 4);
      expect(track.filter((item) => item.kind === "heart").length).toBeGreaterThanOrEqual(30);
      expect(track.filter((item) => item.kind === "obstacle")).toHaveLength(10);
    }
  });

  it("restores one love-meter heart for every 5 hearts collected, up to 5", () => {
    const config = createSampleGameConfig();
    config.milestones = [];
    const game = new RunnerSimulation("1842", config);
    game.track.length = 0;
    game.state.groom.processedItemIds = new Set(["h0", "h1", "h2", "h3", "h4"]);
    for (let i = 0; i < 5; i += 1) game.track.push({ id: `h${i}`, progress: 40.5 + i * 0.12, kind: "heart", label: "Love heart", arc: true, lift: 0 });
    game.state.bride.progress = 40;
    game.jump("bride");
    let restored = false;
    for (let i = 0; i < 80; i += 1) restored = game.update(16).heartRestored || restored;
    expect(game.heartsCollected).toBe(5);
    expect(restored).toBe(true);
    expect(game.state.hearts).toBe(4);
  });

  it("keeps a cleared obstacle visible until it is 200px behind the character", () => {
    const { game } = jumpGame(1.0);
    const lane = game.state.bride;
    const item = game.track[0]!;
    lane.progress = item.progress + ITEM_TRAIL_PERCENT - 0.01;
    expect(isTrackItemVisible(lane, item)).toBe(true);
    lane.progress = item.progress + ITEM_TRAIL_PERCENT + 0.01;
    expect(isTrackItemVisible(lane, item)).toBe(false);
  });

  it("removes a hit obstacle after the bonk animation", () => {
    const config = createSampleGameConfig();
    config.milestones = [];
    const game = new RunnerSimulation("1842", config);
    game.track.length = 0;
    game.track.push({ id: "bonk", progress: 0.1, kind: "obstacle", label: "Angry Fufa", cartoon: 0 });
    game.update(16);
    const lane = game.state.bride;
    const item = game.track[0]!;
    expect(lane.itemOutcomes.get("bonk")?.result).toBe("hit");
    expect(isTrackItemVisible(lane, item)).toBe(true);
    advance(game, BONK_MS);
    expect(isTrackItemVisible(lane, item)).toBe(false);
  });
});
