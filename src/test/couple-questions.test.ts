import { describe, expect, it } from "vitest";

import { COUPLE_QUESTIONS, type CoupleQuestion } from "@/lib/couple-questions";
import { createSampleGameConfig } from "@/lib/game-config";
import { isAnswerFromRoleHolder } from "@/lib/game-realtime";
import { QUESTION_TIME_MS, QUIZ_REVEAL_MS, RunnerSimulation, scoreCoupleAnswers } from "@/lib/runner-engine";

const known: CoupleQuestion = { id: "k", text: "?", options: ["A", "B", "C"], correctIndex: 1, revealLine: "Oops" };
const opinion: CoupleQuestion = { id: "o", text: "?", options: ["Yuvraj", "Prakriti"], correctIndex: null, revealLine: "Oops" };

function atGate(game: RunnerSimulation) {
  game.skipToNextMilestone();
  game.update(16);
}

function advance(game: RunnerSimulation, ms: number) {
  for (let remaining = ms; remaining > 0; remaining -= 50) game.update(Math.min(remaining, 50));
}

describe("couple questions round", () => {
  it("has five editable questions with valid answers", () => {
    expect(COUPLE_QUESTIONS).toHaveLength(5);
    for (const q of COUPLE_QUESTIONS) {
      expect(q.options.length).toBeGreaterThanOrEqual(2);
      expect(q.options.length).toBeLessThanOrEqual(4);
      if (q.correctIndex !== null) expect(q.options[q.correctIndex]).toBeDefined();
    }
  });

  it("asks question N at gate N, then the rest in a Final Round after the last gate", () => {
    const config = createSampleGameConfig();
    const game = new RunnerSimulation("1842", config);
    game.state.fufa.phase = "done";
    for (let gate = 0; gate < config.milestones.length; gate += 1) {
      atGate(game);
      expect(game.state.gateIndex).toBe(gate);
      expect(game.currentQuestion?.id).toBe(COUPLE_QUESTIONS[gate]?.id);
      game.answer("bride", COUPLE_QUESTIONS[gate]!.id, 0);
      game.answer("groom", COUPLE_QUESTIONS[gate]!.id, 0);
      game.update(16);
      advance(game, QUIZ_REVEAL_MS + 50);
      if (gate < config.milestones.length - 1) expect(game.state.quiz).toBeNull();
    }
    expect(game.currentQuestion?.id).toBe(COUPLE_QUESTIONS[4]?.id);
  });

  it("goes from the reveal straight to running, with no photo phase", () => {
    const game = new RunnerSimulation("1842", createSampleGameConfig());
    game.state.fufa.phase = "done";
    atGate(game);
    advance(game, QUESTION_TIME_MS);
    expect(game.state.quiz?.phase).toBe("reveal");
    advance(game, QUIZ_REVEAL_MS + 50);
    expect(game.state.quiz).toBeNull();
    expect(game.state.bride.gateStopped).toBe(false);
  });

  it("shows only the photo at gates beyond the question list", () => {
    const game = new RunnerSimulation("1842", createSampleGameConfig(), false, []);
    game.skipToNextMilestone();
    expect(game.update(16).milestone).not.toBeNull();
    expect(game.state.quiz).toBeNull();
  });

  it("ignores answers from a phone that does not hold the role", () => {
    const presence = { a: [{ role: "bride", playerId: "bride-phone", claimedAt: 1 }] };
    expect(isAnswerFromRoleHolder({ type: "answer", role: "bride", questionId: "k", optionIndex: 0, playerId: "bride-phone" }, presence)).toBe(true);
    expect(isAnswerFromRoleHolder({ type: "answer", role: "bride", questionId: "k", optionIndex: 0, playerId: "guest-phone" }, presence)).toBe(false);
    expect(isAnswerFromRoleHolder({ type: "answer", role: "groom", questionId: "k", optionIndex: 0, playerId: "bride-phone" }, presence)).toBe(false);
  });

  it("locks the first answer and ignores wrong question ids", () => {
    const game = new RunnerSimulation("1842", createSampleGameConfig());
    atGate(game);
    const id = game.currentQuestion!.id;
    expect(game.answer("bride", "other", 1)).toBe(false);
    expect(game.answer("bride", id, 1)).toBe(true);
    expect(game.answer("bride", id, 0)).toBe(false);
    expect(game.state.quiz?.answers.bride).toBe(1);
  });

  it("moves on after the 12-second timeout without stalling", () => {
    const game = new RunnerSimulation("1842", createSampleGameConfig());
    atGate(game);
    const hearts = game.state.hearts;
    advance(game, QUESTION_TIME_MS);
    expect(game.state.quiz?.phase).toBe("reveal");
    expect(game.state.quiz?.answers).toEqual({ bride: "pass", groom: "pass" });
    expect(game.state.hearts).toBe(hearts);
    advance(game, QUIZ_REVEAL_MS + 50);
    expect(game.state.quiz).toBeNull();
    expect(game.state.gateIndex).toBe(1);
    expect(game.state.status).toBe("playing");
  });

  it("scores both right +3 hearts/+300, one right +1/+100, none right nothing", () => {
    expect(scoreCoupleAnswers(known, { bride: 1, groom: 1 })).toEqual({ outcome: "both", hearts: 3, score: 300 });
    expect(scoreCoupleAnswers(known, { bride: 1, groom: 2 })).toEqual({ outcome: "one", hearts: 1, score: 100 });
    expect(scoreCoupleAnswers(known, { bride: 1, groom: "pass" })).toEqual({ outcome: "one", hearts: 1, score: 100 });
    expect(scoreCoupleAnswers(known, { bride: 0, groom: 2 })).toEqual({ outcome: "none", hearts: 0, score: 0 });
  });

  it("scores opinion questions on a match only", () => {
    expect(scoreCoupleAnswers(opinion, { bride: 1, groom: 1 })).toEqual({ outcome: "both", hearts: 3, score: 300 });
    expect(scoreCoupleAnswers(opinion, { bride: 0, groom: 1 }).outcome).toBe("none");
    expect(scoreCoupleAnswers(opinion, { bride: "pass", groom: "pass" }).outcome).toBe("none");
  });

  it("applies the reward to the shared hearts and score", () => {
    const game = new RunnerSimulation("1842", createSampleGameConfig());
    atGate(game);
    const id = game.currentQuestion!.id;
    expect(id).toBe("first-meeting");
    expect(game.currentQuestion!.correctIndex).toBe(3);
    game.answer("bride", id, 3);
    game.answer("groom", id, 3);
    expect(game.update(16).quizResult?.outcome).toBe("both");
    expect(game.state.hearts).toBe(6);
    expect(game.state.score).toBe(300);
  });
});
