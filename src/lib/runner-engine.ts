import type {
  GameConfigDraft,
  GameStateMessage,
  MilestoneDraft,
  PartnerRole,
} from "@/lib/love-story-types";
import { COUPLE_QUESTIONS, type CoupleQuestion } from "@/lib/couple-questions";
import { WEDDING_OBSTACLE_LABELS, obstacleKind, obstacleHitLine, type WeddingObstacleKind } from "@/lib/wedding-obstacles";

export const RUNNER_LOGICAL_WIDTH = 1920;
export const RUNNER_LOGICAL_HEIGHT = 1080;
export const RUNNER_LANE_HEIGHT = RUNNER_LOGICAL_HEIGHT / 2;
export const TARGET_GAME_DURATION_MS = 150_000;
export const QUESTION_TIME_MS = 12_000;
export const QUIZ_REVEAL_MS = 3_000;
/** Typical time one question takes (answering, reveal), used to budget the run. */
export const QUESTION_ESTIMATE_MS = 11_000;
export const ARC_HEART_SCORE = 50;
export const HEARTS_PER_RESTORE = 5;
export const MAX_RESTORED_HEARTS = 5;
export const START_COUNTDOWN_MS = 3_000;
export const MILESTONE_HOLD_MS = 3_000;
export const OBSTACLES_PER_LANE = 10;
export const JUMP_DURATION_MS = 1_500;
/** Half-width of the body overlap zone, about 55px each side of the character at a 9% view distance. */
export const HIT_ZONE_PERCENT = 0.33;
export const CLEAR_BONUS = 25;
export const BONK_MS = 400;
export const COLLECT_POP_MS = 250;
/** About 200px behind the character at a 9% view distance. */
export const ITEM_TRAIL_PERCENT = 1.2;

export type ItemOutcome = "hit" | "cleared" | "collected" | "missed";

export function isAirborne(lane: Pick<RunnerLaneState, "jumpRemainingMs">) {
  if (lane.jumpRemainingMs <= 0) return false;
  const jumpProgress = 1 - lane.jumpRemainingMs / JUMP_DURATION_MS;
  return jumpProgress >= 0.1 && jumpProgress <= 0.9;
}

/** Whether a track item should still be drawn for this lane. */
export function isTrackItemVisible(lane: RunnerLaneState, item: TrackItem) {
  const outcome = lane.itemOutcomes.get(item.id);
  if (outcome?.result === "hit" && lane.animationTimeMs - outcome.atMs >= BONK_MS) return false;
  if (outcome?.result === "collected" && lane.animationTimeMs - outcome.atMs >= COLLECT_POP_MS) return false;
  return lane.progress - item.progress <= ITEM_TRAIL_PERCENT;
}
export const DHOL_BOOST_DURATION_MS = 3_000;

export type TrackItemKind = "obstacle" | "heart" | "flower" | "dhol" | "laddoo" | "petals" | "ring";
export const FUFA_PROGRESS = 60;
export const FUFA_BEAT_MS = 5_000;
export const FUFA_GRUMBLE_MS = 3_500;
export const FUFA_JUMP_WINDOW_MS = JUMP_DURATION_MS / 2;
export const HIT_REACTION_MS = 2_500;
/** Celebration sequence length, then the "Forever begins here" card follows ~10s later. */
export const FINALE_SEQUENCE_MS = 15_000;
export const FINALE_FOREVER_MS = FINALE_SEQUENCE_MS;

/** Running time left after countdown, questions, the Fufa beat and the finale fit a ~150s game. */
export function getRunDurationMs(milestoneCount: number, questionCount = COUPLE_QUESTIONS.length) {
  const gates = Math.max(0, milestoneCount);
  const questions = Math.max(0, questionCount);
  const photoOnlyGates = Math.max(0, gates - questions);
  return Math.max(
    30_000,
    TARGET_GAME_DURATION_MS - START_COUNTDOWN_MS - FUFA_BEAT_MS - FINALE_SEQUENCE_MS - questions * QUESTION_ESTIMATE_MS - photoOnlyGates * MILESTONE_HOLD_MS,
  );
}

export type QuizAnswer = number | "pass" | null;
export type QuizOutcome = "both" | "one" | "none";
export interface QuizResult { outcome: QuizOutcome; hearts: number; score: number }

/** Both right (or matching on an opinion question) = +3 hearts/+300; one right = +1/+100; else nothing. */
export function scoreCoupleAnswers(question: CoupleQuestion, answers: Record<PartnerRole, QuizAnswer>): QuizResult {
  const { bride, groom } = answers;
  if (question.correctIndex === null) {
    const match = typeof bride === "number" && bride === groom;
    return match ? { outcome: "both", hearts: 3, score: 300 } : { outcome: "none", hearts: 0, score: 0 };
  }
  const correct = [bride, groom].filter((answer) => answer === question.correctIndex).length;
  if (correct === 2) return { outcome: "both", hearts: 3, score: 300 };
  if (correct === 1) return { outcome: "one", hearts: 1, score: 100 };
  return { outcome: "none", hearts: 0, score: 0 };
}

export interface QuizState {
  queue: number[];
  questionIndex: number;
  phase: "asking" | "reveal";
  elapsedMs: number;
  answers: Record<PartnerRole, QuizAnswer>;
  result: QuizResult | null;
  milestone: MilestoneDraft | null;
  atGate: boolean;
}
/** @deprecated kept for the default 4-milestone run; use getRunDurationMs. */
export const TARGET_RUN_DURATION_MS = getRunDurationMs(4);

export function finaleStageAt(elapsedMs: number): "celebration" | "playAgain" {
  return elapsedMs >= FINALE_FOREVER_MS ? "playAgain" : "celebration";
}

export interface TrackItem {
  id: string;
  progress: number;
  kind: TrackItemKind;
  label: string;
  cartoon?: WeddingObstacleKind;
  /** Heart in the small arc over an obstacle; lift raises the middle one. */
  arc?: boolean;
  lift?: number;
}

export interface RunnerLaneState {
  progress: number;
  jumpRemainingMs: number;
  stumbleRemainingMs: number;
  animationTimeMs: number;
  gateStopped: boolean;
  processedItemIds: Set<string>;
  itemOutcomes: Map<string, { result: ItemOutcome; atMs: number }>;
  hitReaction: string | null;
  hitReactionRemainingMs: number;
  clearReaction: string | null;
  clearReactionRemainingMs: number;
}

export interface RunnerWorldState {
  status: GameStateMessage["status"];
  score: number;
  hearts: number;
  gateIndex: number;
  gatePopupRemainingMs: number;
  refillMessage: string | null;
  refillMessageRemainingMs: number;
  boostRemainingMs: number;
  currentMilestone: string | null;
  bride: RunnerLaneState;
  groom: RunnerLaneState;
  gateProgress: number[];
  track: TrackItem[];
  quiz: QuizState | null;
  finalRoundDone: boolean;
  fufa: { phase: "pending" | "angry" | "blessing" | "grumble" | "done"; elapsedMs: number; jumps: Record<PartnerRole, number | null>; rewardPending: boolean };
}

export interface RunnerFrameEvents {
  milestone: MilestoneDraft | null;
  heartsRefilled: string | null;
  finale: boolean;
  heartCollected: boolean;
  /** A love-meter heart was restored from collected hearts. */
  heartRestored: boolean;
  flowerCollected: boolean;
  dholCollected: boolean;
  stumbled: boolean;
  blessing: boolean;
  cleared: boolean;
  question: QuizState | null;
  quizResult: QuizResult | null;
}

export function seedFromRoomCode(roomCode: string): number {
  let seed = 2_166_136_261;
  for (const character of roomCode) {
    seed = Math.imul(seed ^ character.charCodeAt(0), 16_777_619) >>> 0;
  }
  return seed || 1;
}

function seededRandom(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let mixed = value;
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296;
  };
}

export function createTrack(
  seed: number,
  milestoneCount: number,
  _savedObstacleLabels: string[] = [],
): TrackItem[] {
  // Saved labels are ignored: every run uses the 10 built-in obstacles exactly once, in a seeded order.
  const random = seededRandom(seed);
  const labels = [...WEDDING_OBSTACLE_LABELS];
  for (let i = labels.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [labels[i], labels[j]] = [labels[j] ?? "", labels[i] ?? ""];
  }
  let nextObstacle = 0;
  const safeMilestoneCount = Math.max(0, milestoneCount);
  const gateProgress = Array.from(
    { length: safeMilestoneCount },
    (_, index) => ((index + 1) / (safeMilestoneCount + 1)) * 100,
  );
  const clearZones = [...gateProgress, FUFA_PROGRESS];
  const blocked = (value: number) => clearZones.some((zone) => Math.abs(zone - value) < 2.5);
  const obstacleAt: number[] = [];
  const first = 5;
  const last = 94;
  const step = (last - first) / (OBSTACLES_PER_LANE - 1);
  for (let slot = 0; slot < OBSTACLES_PER_LANE; slot += 1) {
    let value = slot === 0 ? first : first + slot * step + (random() - 0.5) * 2.4;
    for (let tries = 0; tries < 8 && blocked(value); tries += 1) {
      const zone = clearZones.find((candidate) => Math.abs(candidate - value) < 2.5) ?? value;
      value = value >= zone ? zone + 2.6 : zone - 2.6;
    }
    const previous = obstacleAt[obstacleAt.length - 1];
    if (previous !== undefined) value = Math.max(value, previous + 3.6);
    while (blocked(value) && value < 97) value += 0.1;
    obstacleAt.push(Math.min(97, value));
  }

  const placements: { progress: number; obstacle: boolean; heart?: boolean; arc?: boolean; lift?: number }[] = obstacleAt.map((value) => ({ progress: value, obstacle: true }));
  for (let gap = 0; gap < obstacleAt.length - 1; gap += 1) {
    const a = obstacleAt[gap] ?? 0;
    const b = obstacleAt[gap + 1] ?? 0;
    const mid = a + (b - a) * (0.4 + random() * 0.2);
    if (random() < 0.6 && mid - a >= 3.6 && b - mid >= 3.6 && !blocked(mid)) {
      placements.push({ progress: mid, obstacle: false });
      const heartAt = mid + 1.4;
      if (b - heartAt >= 2 && !blocked(heartAt)) placements.push({ progress: heartAt, obstacle: false, heart: true });
    }
  }
  // A small arc of three hearts over every obstacle, collected by jumping over it.
  for (const value of obstacleAt) {
    for (const [offset, lift] of [[-0.7, 0], [0, 1], [0.7, 0]] as const) {
      const at = value + offset;
      if (!blocked(at) && at < 100) placements.push({ progress: at, obstacle: false, heart: true, arc: true, lift });
    }
  }
  // Top up with gap hearts so every run offers at least 30 hearts.
  const heartCount = () => placements.filter((placement) => placement.heart).length;
  for (let gap = 0; gap < obstacleAt.length - 1 && heartCount() < 30; gap += 1) {
    const a = obstacleAt[gap] ?? 0;
    const b = obstacleAt[gap + 1] ?? 0;
    const at = a + (b - a) * 0.3;
    if (at - a >= 2 && b - at >= 2 && !blocked(at) && !placements.some((placement) => Math.abs(placement.progress - at) < 1)) placements.push({ progress: at, obstacle: false, heart: true });
  }
  if (!placements.some((placement) => !placement.obstacle && !placement.heart)) {
    // Always keep at least one collectible between obstacles.
    for (let gap = 0; gap < obstacleAt.length - 1; gap += 1) {
      const from = (obstacleAt[gap] ?? 0) + 3.6;
      const to = (obstacleAt[gap + 1] ?? 0) - 3.6;
      let spot: number | null = null;
      for (let value = from; value <= to && spot === null; value += 0.2) if (!blocked(value)) spot = value;
      if (spot !== null) {
        placements.push({ progress: spot, obstacle: false });
        break;
      }
    }
  }
  placements.sort((x, y) => x.progress - y.progress);

  const items: TrackItem[] = [];
  placements.forEach((placement, index) => {
    const roll = placement.arc ? 0 : random();
    const kind: TrackItemKind = placement.heart ? "heart" : placement.obstacle ? "obstacle" : roll < 0.3 ? "heart" : roll < 0.5 ? "flower" : roll < 0.65 ? "laddoo" : roll < 0.78 ? "petals" : roll < 0.9 ? "ring" : "dhol";
    const label =
      kind === "obstacle"
        ? (labels[nextObstacle++ % labels.length] ?? "Angry Fufa")
        : kind === "heart"
          ? "Love heart"
          : kind === "dhol"
            ? "Dhol Boost"
            : kind === "laddoo" ? "Shaadi laddoo" : kind === "petals" ? "Rose petals" : kind === "ring" ? "Ring box" : "Good-luck flower";
    items.push({ id: `track-item-${index}`, progress: Number(placement.progress.toFixed(2)), kind, label, ...(kind === "obstacle" ? { cartoon: obstacleKind(label, index) } : {}), ...(placement.arc ? { arc: true, lift: placement.lift ?? 0 } : {}) });
  });

  return items;
}

function createLane(): RunnerLaneState {
  return {
    progress: 0,
    jumpRemainingMs: 0,
    stumbleRemainingMs: 0,
    animationTimeMs: 0,
    gateStopped: false,
    processedItemIds: new Set(),
    itemOutcomes: new Map(),
    hitReaction: null,
    hitReactionRemainingMs: 0,
    clearReaction: null,
    clearReactionRemainingMs: 0,
  };
}

const HEARTS_RETURN_MESSAGES = [
  "Love is back! Sharma Uncle’s questions can wait.",
  "The love meter got a little dramatic. Hearts restored!",
  "A tiny wedding-day wobble. Love says keep dancing!",
];

function smoothStep(value: number) {
  const clamped = Math.max(0, Math.min(1, value));
  return clamped * clamped * (3 - 2 * clamped);
}

function paceShape(progress: number) {
  const position = Math.max(0, Math.min(100, progress)) / 100;
  return position <= 0.5
    ? 0.93 + 0.14 * smoothStep(position * 2)
    : 1.07 - 0.14 * smoothStep((position - 0.5) * 2);
}

// Harmonic mean, so the time to cover the course (not the average speed) matches the target.
const PACE_NORMALIZER = 200 / Array.from({ length: 200 }, (_, index) => 1 / paceShape(index / 2 + 0.25)).reduce(
  (total, value) => total + value,
  0,
);

/** Normalised so the changing pace still covers the course in the computed run duration. */
export function getRunPaceMultiplier(progress: number) {
  return paceShape(progress) / PACE_NORMALIZER;
}

export class RunnerSimulation {
  readonly state: RunnerWorldState;
  readonly track: TrackItem[];
  readonly milestones: MilestoneDraft[];
  readonly runDurationMs: number;
  readonly questions: CoupleQuestion[];
  practiceBots: boolean;
  private random: () => number;

  constructor(roomCode: string, config: GameConfigDraft, practiceBots = false, questions: CoupleQuestion[] = COUPLE_QUESTIONS) {
    const seed = seedFromRoomCode(roomCode);
    this.random = seededRandom(seed ^ 0xa5a5a5a5);
    this.milestones = config.milestones;
    this.questions = questions;
    this.runDurationMs = getRunDurationMs(config.milestones.length, questions.length);
    this.track = createTrack(seed, config.milestones.length, config.obstacleLabels);
    this.practiceBots = practiceBots;
    this.state = {
      status: "playing",
      score: 0,
      hearts: 3,
      gateIndex: 0,
      gatePopupRemainingMs: 0,
      refillMessage: null,
      refillMessageRemainingMs: 0,
      boostRemainingMs: 0,
      currentMilestone: null,
      bride: createLane(),
      groom: createLane(),
      gateProgress: Array.from(
        { length: config.milestones.length },
        (_, index) => ((index + 1) / (config.milestones.length + 1)) * 100,
      ),
      track: this.track,
      quiz: null,
      finalRoundDone: false,
      fufa: { phase: "pending", elapsedMs: 0, jumps: { bride: null, groom: null }, rewardPending: false },
    };
  }

  jump(role: PartnerRole) {
    const lane = this.state[role];
    const fufa = this.state.fufa;
    if (this.state.status === "playing" && fufa.phase === "angry") {
      lane.jumpRemainingMs = JUMP_DURATION_MS;
      fufa.jumps[role] = fufa.elapsedMs;
      const other = fufa.jumps[role === "bride" ? "groom" : "bride"];
      if (other !== null && Math.abs(fufa.elapsedMs - other) <= FUFA_JUMP_WINDOW_MS) {
        fufa.phase = "blessing";
        this.state.hearts += 3;
        fufa.rewardPending = true;
      }
      return;
    }
    if (this.state.status !== "playing" || lane.gateStopped || lane.stumbleRemainingMs > 0) return;
    lane.jumpRemainingMs = JUMP_DURATION_MS;
  }

  pause() {
    if (this.state.status === "playing") this.state.status = "paused";
  }

  resume() {
    if (this.state.status === "paused") this.state.status = "playing";
  }

  restart() {
    this.state.status = "playing";
    this.state.score = 0;
    this.state.hearts = 3;
    this.heartsCollected = 0;
    this.state.gateIndex = 0;
    this.state.gatePopupRemainingMs = 0;
    this.state.refillMessage = null;
    this.state.refillMessageRemainingMs = 0;
    this.state.boostRemainingMs = 0;
    this.state.currentMilestone = null;
    this.state.bride = createLane();
    this.state.groom = createLane();
    this.state.quiz = null;
    this.state.finalRoundDone = false;
    this.state.fufa = { phase: "pending", elapsedMs: 0, jumps: { bride: null, groom: null }, rewardPending: false };
  }

  skipToNextMilestone() {
    if (this.state.quiz) {
      this.skipQuestion();
      return;
    }
    if (this.state.gatePopupRemainingMs > 0) {
      this.state.status = "playing";
      this.state.gatePopupRemainingMs = 1;
      return;
    }

    const gate = this.state.gateProgress[this.state.gateIndex];
    this.state.status = "playing";
    if (gate === undefined) {
      this.state.bride.progress = 100;
      this.state.groom.progress = 100;
      return;
    }

    for (const lane of [this.state.bride, this.state.groom]) {
      lane.progress = gate;
      lane.gateStopped = true;
    }
    this.state.currentMilestone = this.milestones[this.state.gateIndex]?.title ?? null;
  }

  get currentQuestion(): CoupleQuestion | null {
    const quiz = this.state.quiz;
    return quiz ? (this.questions[quiz.questionIndex] ?? null) : null;
  }

  /** Records a lock-in (or pass when optionIndex is null). Returns false when ignored. */
  answer(role: PartnerRole, questionId: string, optionIndex: number | null) {
    const quiz = this.state.quiz;
    const question = this.currentQuestion;
    if (!quiz || !question || quiz.phase !== "asking" || question.id !== questionId || quiz.answers[role] !== null) return false;
    if (optionIndex !== null && (!Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= question.options.length)) return false;
    quiz.answers[role] = optionIndex === null ? "pass" : optionIndex;
    return true;
  }

  /** Host control: close answers now, or move past the reveal. */
  skipQuestion() {
    const quiz = this.state.quiz;
    if (!quiz) return;
    if (quiz.phase === "asking") quiz.elapsedMs = QUESTION_TIME_MS;
    else this.advanceQuiz();
  }

  /** Hearts collected by both lanes this run; every few restore one love-meter heart. */
  heartsCollected = 0;

  private showClearReaction(lane: RunnerLaneState, item: TrackItem) {
    if (lane.hitReactionRemainingMs > 0) return;
    lane.clearReaction = obstacleHitLine(item.cartoon ?? obstacleKind(item.label, 0));
    lane.clearReactionRemainingMs = HIT_REACTION_MS;
  }

  private startQuiz(queue: number[], milestone: MilestoneDraft | null, atGate: boolean, events: RunnerFrameEvents) {
    const [first] = queue;
    if (first === undefined) return;
    this.state.quiz = { queue, questionIndex: first, phase: "asking", elapsedMs: 0, answers: { bride: null, groom: null }, result: null, milestone, atGate };
    events.question = this.state.quiz;
  }

  private advanceQuiz(events?: RunnerFrameEvents) {
    const quiz = this.state.quiz;
    if (!quiz) return;
    quiz.queue.shift();
    const next = quiz.queue[0];
    if (next !== undefined) {
      Object.assign(quiz, { questionIndex: next, phase: "asking", elapsedMs: 0, answers: { bride: null, groom: null }, result: null });
      if (events) events.question = quiz;
      return;
    }
    this.state.quiz = null;
    if (quiz.atGate) {
      this.state.gateIndex += 1;
      this.state.currentMilestone = null;
      this.state.bride.gateStopped = false;
      this.state.groom.gateStopped = false;
    } else this.state.finalRoundDone = true;
  }

  private updateQuiz(delta: number, events: RunnerFrameEvents) {
    const quiz = this.state.quiz;
    const question = this.currentQuestion;
    if (!quiz) return;
    for (const lane of [this.state.bride, this.state.groom]) lane.animationTimeMs += delta;
    if (!question) {
      this.advanceQuiz(events);
      return;
    }
    quiz.elapsedMs += delta;
    if (quiz.phase === "asking") {
      if (this.practiceBots) {
        const botPick = question.correctIndex ?? 0;
        if (quiz.elapsedMs >= 4_200) this.answer("bride", question.id, botPick);
        if (quiz.elapsedMs >= 4_500) this.answer("groom", question.id, botPick);
      }
      const bothIn = quiz.answers.bride !== null && quiz.answers.groom !== null;
      if (bothIn || quiz.elapsedMs >= QUESTION_TIME_MS) {
        // Anyone who has not answered is skipped, so the game never stalls.
        if (quiz.answers.bride === null) quiz.answers.bride = "pass";
        if (quiz.answers.groom === null) quiz.answers.groom = "pass";
        quiz.result = scoreCoupleAnswers(question, quiz.answers);
        this.state.hearts += quiz.result.hearts;
        this.state.score += quiz.result.score;
        quiz.phase = "reveal";
        quiz.elapsedMs = 0;
        events.quizResult = quiz.result;
      }
    } else if (quiz.phase === "reveal" && quiz.elapsedMs >= QUIZ_REVEAL_MS) this.advanceQuiz(events);
  }

  update(deltaMs: number): RunnerFrameEvents {
    const events: RunnerFrameEvents = {
      milestone: null,
      heartsRefilled: null,
      finale: false,
      heartCollected: false,
      heartRestored: false,
      flowerCollected: false,
      dholCollected: false,
      stumbled: false,
      blessing: false,
      cleared: false,
      question: null,
      quizResult: null,
    };
    if (this.state.status !== "playing") return events;

    const delta = Math.max(0, Math.min(deltaMs, 50));
    for (const lane of [this.state.bride, this.state.groom]) {
      lane.hitReactionRemainingMs = Math.max(0, lane.hitReactionRemainingMs - delta);
      if (lane.hitReactionRemainingMs === 0) lane.hitReaction = null;
      lane.clearReactionRemainingMs = Math.max(0, lane.clearReactionRemainingMs - delta);
      if (lane.clearReactionRemainingMs === 0) lane.clearReaction = null;
    }
    if (this.state.quiz) {
      this.updateQuiz(delta, events);
      return events;
    }
    const fufa = this.state.fufa;
    if (fufa.phase === "pending" && Math.min(this.state.bride.progress, this.state.groom.progress) >= FUFA_PROGRESS && this.state.gatePopupRemainingMs === 0 && !this.state.bride.gateStopped) {
      fufa.phase = "angry";
    }
    if (fufa.phase !== "pending" && fufa.phase !== "done") {
      fufa.elapsedMs += delta;
      if (this.practiceBots && fufa.phase === "angry") {
        if (fufa.elapsedMs >= 1_000 && fufa.jumps.bride === null) this.jump("bride");
        if (fufa.elapsedMs >= 1_200 && fufa.jumps.groom === null) this.jump("groom");
      }
      for (const lane of [this.state.bride, this.state.groom]) {
        lane.animationTimeMs += delta;
        lane.jumpRemainingMs = Math.max(0, lane.jumpRemainingMs - delta);
      }
      if (fufa.phase === "angry" && fufa.elapsedMs >= FUFA_GRUMBLE_MS) fufa.phase = "grumble";
      events.blessing = fufa.rewardPending;
      fufa.rewardPending = false;
      if (fufa.elapsedMs >= FUFA_BEAT_MS) fufa.phase = "done";
      return events;
    }
    if (this.state.refillMessageRemainingMs > 0) {
      this.state.refillMessageRemainingMs = Math.max(0, this.state.refillMessageRemainingMs - delta);
      if (this.state.refillMessageRemainingMs === 0) this.state.refillMessage = null;
    }

    if (this.state.gatePopupRemainingMs > 0) {
      this.state.gatePopupRemainingMs = Math.max(0, this.state.gatePopupRemainingMs - delta);
      if (this.state.gatePopupRemainingMs === 0) {
        this.state.gateIndex += 1;
        this.state.currentMilestone = null;
        this.state.bride.gateStopped = false;
        this.state.groom.gateStopped = false;
      }
      return events;
    }

    this.state.boostRemainingMs = Math.max(0, this.state.boostRemainingMs - delta);
    const averageProgress = (this.state.bride.progress + this.state.groom.progress) / 2;
    const boostMultiplier = this.state.boostRemainingMs > 0 ? 1.28 : 1;
    // Keep the Dhol lift without introducing a fast stretch at the gentler pace.
    const pace = Math.min(1.08, getRunPaceMultiplier(averageProgress) * boostMultiplier);
    const runSpeed = (100 / this.runDurationMs) * pace;
    for (const role of ["bride", "groom"] as const) {
      const lane = this.state[role];
      lane.animationTimeMs += delta;
      if (lane.gateStopped) continue;

      const obstacleAhead = this.track.find(
        (item) => item.kind === "obstacle" && item.progress >= lane.progress && !lane.processedItemIds.has(item.id),
      );
      if (
        this.practiceBots &&
        lane.jumpRemainingMs === 0 &&
        lane.stumbleRemainingMs === 0 &&
        obstacleAhead &&
        obstacleAhead.progress - lane.progress > 0 &&
        obstacleAhead.progress - lane.progress <= 1.1
      ) {
        lane.jumpRemainingMs = JUMP_DURATION_MS;
      }

      const previousProgress = lane.progress;
      const stumbleActive = lane.stumbleRemainingMs > 0;
      const speedFactor = stumbleActive ? 0.22 : 1;
      lane.stumbleRemainingMs = Math.max(0, lane.stumbleRemainingMs - delta);
      lane.jumpRemainingMs = Math.max(0, lane.jumpRemainingMs - delta);
      lane.progress = Math.min(100, lane.progress + runSpeed * delta * speedFactor);

      const airborne = isAirborne(lane);
      for (const item of this.track) {
        if (lane.processedItemIds.has(item.id)) continue;
        const crossed = previousProgress < item.progress - HIT_ZONE_PERCENT && lane.progress > item.progress + HIT_ZONE_PERCENT;
        const inZone = Math.abs(item.progress - lane.progress) <= HIT_ZONE_PERCENT || crossed;
        const resolve = (result: ItemOutcome) => {
          lane.processedItemIds.add(item.id);
          lane.itemOutcomes.set(item.id, { result, atMs: lane.animationTimeMs });
        };

        if (inZone) {
          if (item.kind === "obstacle") {
            if (!airborne) {
              resolve("hit");
              lane.stumbleRemainingMs = 900;
              this.state.hearts -= 1;
              lane.hitReaction = obstacleHitLine(item.cartoon ?? obstacleKind(item.label, 0));
              lane.hitReactionRemainingMs = HIT_REACTION_MS;
              lane.clearReaction = null;
              lane.clearReactionRemainingMs = 0;
              events.stumbled = true;
            } else if (crossed) {
              resolve("cleared");
              this.state.score += CLEAR_BONUS;
              events.cleared = true;
              this.showClearReaction(lane, item);
            }
          } else if (airborne) {
            resolve("collected");
            this.state.score += item.kind === "heart" ? (item.arc ? ARC_HEART_SCORE : 150) : item.kind === "dhol" ? 200 : item.kind === "ring" ? 250 : 100;
            if (item.kind === "heart") {
              events.heartCollected = true;
              this.heartsCollected += 1;
              if (this.heartsCollected % HEARTS_PER_RESTORE === 0 && this.state.hearts < MAX_RESTORED_HEARTS) {
                this.state.hearts += 1;
                events.heartRestored = true;
              }
            }
            else if (item.kind === "dhol") {
              this.state.boostRemainingMs = DHOL_BOOST_DURATION_MS;
              events.dholCollected = true;
            } else events.flowerCollected = true;
          } else if (crossed) resolve("missed");
          continue;
        }

        if (lane.progress > item.progress + HIT_ZONE_PERCENT && previousProgress <= item.progress + HIT_ZONE_PERCENT) {
          if (item.kind === "obstacle") {
            resolve("cleared");
            this.state.score += CLEAR_BONUS;
            events.cleared = true;
            this.showClearReaction(lane, item);
          } else resolve("missed");
        }
      }

      const gatePosition = this.state.gateProgress[this.state.gateIndex];
      if (gatePosition !== undefined && lane.progress >= gatePosition) {
        lane.progress = gatePosition;
        lane.gateStopped = true;
        const milestone = this.milestones[this.state.gateIndex];
        this.state.currentMilestone = milestone?.title ?? null;
      }
    }

    if (this.state.hearts <= 0) {
      this.state.hearts = 3;
      const index = Math.floor(this.random() * HEARTS_RETURN_MESSAGES.length);
      this.state.refillMessage = HEARTS_RETURN_MESSAGES[index] ?? HEARTS_RETURN_MESSAGES[0] ?? "Love is back!";
      this.state.refillMessageRemainingMs = 2_700;
      events.heartsRefilled = this.state.refillMessage;
    }

    const milestone = this.milestones[this.state.gateIndex];
    if (milestone && this.state.bride.gateStopped && this.state.groom.gateStopped) {
      this.state.currentMilestone = milestone.title;
      const gate = this.state.gateIndex;
      const isLastGate = gate === this.milestones.length - 1;
      const queue = gate < this.questions.length
        ? Array.from({ length: isLastGate ? this.questions.length - gate : 1 }, (_, i) => gate + i)
        : [];
      if (queue.length > 0) this.startQuiz(queue, milestone, true, events);
      else {
        this.state.gatePopupRemainingMs = MILESTONE_HOLD_MS;
        events.milestone = milestone;
      }
    } else if (
      this.state.gateIndex >= this.milestones.length &&
      this.state.bride.progress >= 100 &&
      this.state.groom.progress >= 100 &&
      this.milestones.length === 0 &&
      !this.state.finalRoundDone &&
      this.questions.length > 0
    ) {
      this.startQuiz(this.questions.map((_, i) => i), null, false, events);
    } else if (
      this.state.gateIndex >= this.milestones.length &&
      this.state.bride.progress >= 100 &&
      this.state.groom.progress >= 100
    ) {
      this.state.status = "complete";
      events.finale = true;
    }

    return events;
  }

  getGameState(): GameStateMessage {
    const positionPercent = (this.state.bride.progress + this.state.groom.progress) / 2;
    return {
      type: "state",
      status: this.state.status,
      score: this.state.score,
      hearts: this.state.hearts,
      positionPercent: Number(positionPercent.toFixed(2)),
      currentMilestone: this.state.currentMilestone,
      activeQuestionId: this.state.quiz?.phase === "asking" ? (this.currentQuestion?.id ?? null) : null,
      lanePositions: {
        bride: Number(this.state.bride.progress.toFixed(2)),
        groom: Number(this.state.groom.progress.toFixed(2)),
      },
      gateWaiting: {
        bride: this.state.bride.gateStopped,
        groom: this.state.groom.gateStopped,
      },
    };
  }
}