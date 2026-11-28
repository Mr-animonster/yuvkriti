import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

import { INTRO_TOTAL_MS, OpeningSequence, resolveIntroCards } from "@/lib/intro-story";
import { drawIntroScene, type IntroPose } from "@/components/intro-scene";

import runnerBackground from "@/assets/wedding-runner-background.png";
import mandapBackground from "@/assets/wedding-mandap-finale.png";
import type { GameConfigDraft, GameStateMessage, PartnerRole } from "@/lib/love-story-types";
import {
  JUMP_DURATION_MS,
  isTrackItemVisible,
  BONK_MS,
  COLLECT_POP_MS,
  RunnerSimulation,
  RUNNER_LANE_HEIGHT,
  RUNNER_LOGICAL_HEIGHT,
  RUNNER_LOGICAL_WIDTH,
  getRunDurationMs,
} from "@/lib/runner-engine";
import { getPublicMediaUrl } from "@/lib/game-config";
import type { WeddingSoundEffect } from "@/lib/wedding-audio";
import { drawWeddingObstacle, drawComicBubble, drawFunnyCollectible, drawObstacleNamePlate } from "@/components/wedding-track-art";
import { obstacleKind } from "@/lib/wedding-obstacles";
import { QUESTION_TIME_MS, type QuizState } from "@/lib/runner-engine";
import { FINALE_FOREVER_MS, FINALE_SEQUENCE_MS, START_COUNTDOWN_MS, finaleStageAt } from "@/lib/runner-engine";

const PLAYER_X = 310;
const GROUND_OFFSET = 435;
const VIEW_DISTANCE = 9;
const CHARACTER_SCALE = 0.56;
const TOP_BAR_HEIGHT = 78;

export interface RunnerCanvasHandle {
  jump: (role: PartnerRole) => void;
  pause: () => void;
  resume: () => void;
  skipToNextMilestone: () => void;
  restart: () => void;
  answer: (role: PartnerRole, questionId: string, optionIndex: number | null) => boolean;
  skipQuestion: () => void;
  skipIntro: () => void;
}

export interface QuizView {
  questionId: string;
  text: string;
  options: string[];
  correctIndex: number | null;
  revealLine: string;
  isFinalRound: boolean;
  phase: QuizState["phase"];
  remainingMs: number;
  answers: QuizState["answers"];
  result: QuizState["result"];
  milestone: QuizState["milestone"];
}

function quizViewOf(simulation: RunnerSimulation): QuizView | null {
  const quiz = simulation.state.quiz;
  const question = simulation.currentQuestion;
  if (!quiz || !question) return null;
  return {
    questionId: question.id,
    text: question.text,
    options: question.options,
    correctIndex: question.correctIndex,
    revealLine: question.revealLine,
    isFinalRound: quiz.questionIndex >= simulation.milestones.length,
    phase: quiz.phase,
    remainingMs: quiz.phase === "asking" ? Math.max(0, QUESTION_TIME_MS - quiz.elapsedMs) : 0,
    answers: { ...quiz.answers },
    result: quiz.result,
    milestone: quiz.milestone,
  };
}

interface RunnerCanvasProps {
  roomCode: string;
  config: GameConfigDraft;
  practiceBots: boolean;
  onState: (state: GameStateMessage) => void;
  onMilestone: (milestone: GameConfigDraft["milestones"][number]) => void;
  onHeartsRefilled: (message: string) => void;
  onSoundEffect: (effect: WeddingSoundEffect) => void;
  onFinale: () => void;
  onGo?: () => void;
  onQuiz?: (quiz: QuizView | null) => void;
}

interface CanvasPalette {
  cinemaBlack: string;
  cinemaClear: string;
  background: string;
  foreground: string;
  marigold: string;
  maroon: string;
  gold: string;
  cream: string;
  brideRed: string;
  skin: string;
  secondary: string;
  card: string;
}

interface ConfettiPiece {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  rotation: number;
  rotationSpeed: number;
  size: number;
  color: string;
  round: boolean;
}

function readPalette(): CanvasPalette {
  const style = getComputedStyle(document.documentElement);
  return {
    cinemaBlack: style.getPropertyValue("--cinema-black").trim(),
    cinemaClear: style.getPropertyValue("--cinema-clear").trim(),
    background: style.getPropertyValue("--background").trim(),
    foreground: style.getPropertyValue("--foreground").trim(),
    marigold: style.getPropertyValue("--marigold").trim(),
    maroon: style.getPropertyValue("--maroon").trim(),
    gold: style.getPropertyValue("--wedding-gold").trim(),
    cream: style.getPropertyValue("--cream").trim(),
    brideRed: style.getPropertyValue("--bride-red").trim(),
    skin: style.getPropertyValue("--character-skin").trim(),
    secondary: style.getPropertyValue("--secondary").trim(),
    card: style.getPropertyValue("--card").trim(),
  };
}

function loadImage(source: string): HTMLImageElement {
  const image = new Image();
  image.src = source;
  return image;
}

function drawBackLayer(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  laneTop: number,
  offset: number,
) {
  if (!image.complete || image.naturalWidth === 0) return;
  const tileWidth = RUNNER_LOGICAL_WIDTH;
  const tileHeight = RUNNER_LANE_HEIGHT;
  const sourceHeight = Math.min(470, image.naturalHeight);
  const sourceTop = Math.max(0, Math.min(image.naturalHeight - sourceHeight, 300));
  const firstX = -offset;

  context.save();
  context.beginPath();
  context.rect(0, laneTop, RUNNER_LOGICAL_WIDTH, tileHeight);
  context.clip();
  context.globalAlpha = 0.72;
  for (let tile = 0; tile < 3; tile += 1) {
    context.save();
    context.translate(firstX + tile * tileWidth, 0);
    if (tile % 2 === 1) {
      context.translate(tileWidth, 0);
      context.scale(-1, 1);
    }
    context.drawImage(
      image,
      0,
      sourceTop,
      image.naturalWidth,
      sourceHeight,
      0,
      laneTop,
      tileWidth,
      tileHeight,
    );
    context.restore();
  }
  context.restore();
}

function drawFlower(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  palette: CanvasPalette,
) {
  context.save();
  context.translate(x, y);
  for (let petal = 0; petal < 6; petal += 1) {
    context.rotate(Math.PI / 3);
    context.beginPath();
    context.ellipse(0, -size * 0.7, size * 0.34, size * 0.62, 0, 0, Math.PI * 2);
    context.fillStyle = petal % 2 === 0 ? palette.marigold : palette.gold;
    context.fill();
  }
  context.beginPath();
  context.arc(0, 0, size * 0.28, 0, Math.PI * 2);
  context.fillStyle = palette.maroon;
  context.fill();
  context.restore();
}

function drawLaneBackground(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement,
  laneTop: number,
  worldTime: number,
  laneIndex: number,
  palette: CanvasPalette,
) {
  context.fillStyle = palette.cream;
  context.fillRect(0, laneTop, RUNNER_LOGICAL_WIDTH, RUNNER_LANE_HEIGHT);

  // Three independent layers: distant venue, garden trees, then close flowers.
  const farOffset = (worldTime * 0.009 + laneIndex * 740) % RUNNER_LOGICAL_WIDTH;
  drawBackLayer(context, image, laneTop, farOffset);

  const midOffset = (worldTime * 0.032 + laneIndex * 510) % 420;
  context.save();
  context.globalAlpha = 0.24;
  context.fillStyle = palette.maroon;
  for (let x = -160 - midOffset; x < RUNNER_LOGICAL_WIDTH + 200; x += 420) {
    context.beginPath();
    context.arc(x, laneTop + 338, 76, Math.PI, Math.PI * 2);
    context.arc(x + 70, laneTop + 350, 58, Math.PI, Math.PI * 2);
    context.arc(x - 66, laneTop + 356, 50, Math.PI, Math.PI * 2);
    context.fill();
    context.fillRect(x - 5, laneTop + 340, 10, 82);
  }
  context.restore();

  const nearOffset = (worldTime * 0.072 + laneIndex * 360) % 300;
  context.save();
  context.globalAlpha = 0.72;
  for (let x = -80 - nearOffset; x < RUNNER_LOGICAL_WIDTH + 100; x += 300) {
    drawFlower(context, x, laneTop + 390, 12, palette);
    context.strokeStyle = palette.maroon;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(x, laneTop + 400);
    context.lineTo(x - 13, laneTop + 432);
    context.stroke();
  }
  context.restore();

  const floorY = laneTop + GROUND_OFFSET;
  context.fillStyle = palette.maroon;
  context.fillRect(0, floorY, RUNNER_LOGICAL_WIDTH, 6);
  context.fillStyle = palette.gold;
  context.fillRect(0, floorY + 6, RUNNER_LOGICAL_WIDTH, 4);
  context.fillStyle = palette.secondary;
  context.fillRect(0, floorY + 10, RUNNER_LOGICAL_WIDTH, RUNNER_LANE_HEIGHT - GROUND_OFFSET - 10);
  context.save();
  context.fillStyle = palette.maroon;
  context.globalAlpha = 0.18;
  for (let x = -nearOffset; x < RUNNER_LOGICAL_WIDTH; x += 100) {
    context.fillRect(x, floorY + 38, 34, 3);
  }
  context.restore();
}

function drawHeart(context: CanvasRenderingContext2D, x: number, y: number, size: number, color: string) {
  context.save();
  context.translate(x, y);
  context.scale(size / 32, size / 32);
  context.beginPath();
  context.moveTo(0, 28);
  context.bezierCurveTo(-36, 5, -16, -13, 0, 0);
  context.bezierCurveTo(16, -13, 36, 5, 0, 28);
  context.fillStyle = color;
  context.fill();
  context.restore();
}

function drawDhol(context: CanvasRenderingContext2D, x: number, y: number, palette: CanvasPalette) {
  context.save();
  context.translate(x, y);
  context.rotate(-0.12);
  context.fillStyle = palette.marigold;
  context.beginPath();
  context.roundRect(-25, -17, 50, 34, 9);
  context.fill();
  context.strokeStyle = palette.maroon;
  context.lineWidth = 4;
  context.stroke();
  context.fillStyle = palette.cream;
  context.beginPath();
  context.ellipse(-23, 0, 7, 17, 0, 0, Math.PI * 2);
  context.ellipse(23, 0, 7, 17, 0, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = palette.gold;
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(-17, -14);
  context.lineTo(17, 14);
  context.moveTo(-17, 14);
  context.lineTo(17, -14);
  context.stroke();
  context.restore();
  context.fillStyle = palette.maroon;
  context.font = '700 12px "DM Sans", sans-serif';
  context.textAlign = "center";
  context.fillText("DHOL BOOST", x, y + 38);
}

function drawMandap(context: CanvasRenderingContext2D, x: number, groundY: number, palette: CanvasPalette) {
  const top = groundY - 258;
  context.save();
  context.globalAlpha = 0.96;
  context.strokeStyle = palette.maroon;
  context.lineWidth = 14;
  context.beginPath();
  context.moveTo(x - 112, groundY);
  context.lineTo(x - 112, top + 48);
  context.quadraticCurveTo(x, top - 34, x + 112, top + 48);
  context.lineTo(x + 112, groundY);
  context.stroke();
  context.strokeStyle = palette.gold;
  context.lineWidth = 6;
  context.beginPath();
  context.moveTo(x - 112, groundY);
  context.lineTo(x - 112, top + 48);
  context.quadraticCurveTo(x, top - 34, x + 112, top + 48);
  context.lineTo(x + 112, groundY);
  context.stroke();
  for (let index = 0; index < 9; index += 1) {
    const angle = Math.PI + (index / 8) * Math.PI;
    drawFlower(context, x + Math.cos(angle) * 112, top + 48 + Math.sin(angle) * 82, 13, palette);
  }
  for (const side of [-1, 1]) {
    for (let index = 0; index < 5; index += 1) {
      drawFlower(context, x + side * 112, top + 72 + index * 39, 11, palette);
    }
  }
  context.fillStyle = palette.maroon;
  context.beginPath();
  context.roundRect(x - 75, top + 30, 150, 40, 12);
  context.fill();
  context.fillStyle = palette.cream;
  context.font = '700 21px "DM Sans", sans-serif';
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText("MANDAP", x, top + 51);
  context.restore();
}

const obstacleEntryTimes = new WeakMap<RunnerSimulation["state"]["bride"], Map<string, number>>();

function drawTrackItems(
  context: CanvasRenderingContext2D,
  laneTop: number,
  laneProgress: number,
  items: RunnerSimulation["track"],
  lane: RunnerSimulation["state"]["bride"],
  palette: CanvasPalette,
  time: number,
) {
  const namePlates: { label: string; x: number; alpha: number }[] = [];
  let entryTimes = obstacleEntryTimes.get(lane);
  if (!entryTimes) {
    entryTimes = new Map();
    obstacleEntryTimes.set(lane, entryTimes);
  }
  const now = performance.now();
  for (const item of items) {
    if (!isTrackItemVisible(lane, item)) continue;
    const distance = item.progress - laneProgress;
    if (distance > VIEW_DISTANCE) continue;
    const x = PLAYER_X + (distance / VIEW_DISTANCE) * (RUNNER_LOGICAL_WIDTH - PLAYER_X - 110);
    const outcome = lane.itemOutcomes.get(item.id);
    const since = outcome ? lane.animationTimeMs - outcome.atMs : 0;

    if (outcome?.result === "collected") {
      // Pop with sparkles at the character, then gone.
      const p = Math.min(1, since / COLLECT_POP_MS);
      context.save();
      context.globalAlpha = 1 - p;
      context.fillStyle = palette.gold;
      for (let i = 0; i < 8; i += 1) {
        const angle = (i / 8) * Math.PI * 2;
        context.beginPath();
        context.arc(PLAYER_X + Math.cos(angle) * (18 + p * 46), laneTop + 362 + Math.sin(angle) * (18 + p * 46), 5 * (1 - p) + 2, 0, Math.PI * 2);
        context.fill();
      }
      context.restore();
      continue;
    }

    if (item.kind === "obstacle") {
      const groundY = laneTop + GROUND_OFFSET;
      context.save();
      if (outcome?.result === "hit") {
        // Bonk: topple over and fade out.
        const p = Math.min(1, since / BONK_MS);
        context.globalAlpha = 1 - p;
        context.translate(x, groundY);
        context.rotate(p * 1.35);
        context.translate(-x, -groundY);
      }
      drawWeddingObstacle(context, item.cartoon ?? obstacleKind(item.label, 0), x, groundY, time, palette, 0.88);
      context.restore();
      if (distance >= 0) {
        const enteredAt = entryTimes.get(item.id) ?? now;
        entryTimes.set(item.id, enteredAt);
        namePlates.push({ label: item.label, x, alpha: Math.min(1, (now - enteredAt) / 400) });
      }
      if (outcome?.result === "cleared" && since < 700) {
        const p = since / 700;
        context.save();
        context.globalAlpha = 1 - p;
        context.fillStyle = palette.gold;
        context.font = '700 26px "DM Sans", sans-serif';
        context.textAlign = "center";
        context.fillText("nice! +25", PLAYER_X + 40, laneTop + 250 - p * 40);
        context.restore();
      }
    } else if (item.kind === "heart") {
      // Arc hearts float at jump height over obstacles; the middle one sits higher.
      const heartY = item.arc ? laneTop + 250 - (item.lift ?? 0) * 34 : laneTop + 360;
      context.save();
      context.shadowColor = palette.gold;
      context.shadowBlur = 22;
      drawHeart(context, x, heartY, 28, palette.brideRed);
      context.restore();
      context.beginPath();
      context.arc(x, heartY + 1, 25, 0, Math.PI * 2);
      context.lineWidth = 2.5;
      context.strokeStyle = palette.gold;
      context.stroke();
    } else if (item.kind === "flower") {
      drawFlower(context, x, laneTop + 365, 14, palette);
    } else if (item.kind === "dhol") {
      drawDhol(context, x, laneTop + 360, palette);
    } else {
      drawFunnyCollectible(context, item.kind, x, laneTop + 362, palette);
    }
  }
  // Draw last so the plates stay above all track art, including the heart arcs.
  for (const plate of namePlates) drawObstacleNamePlate(context, plate.label, plate.x, laneTop + 208, palette, plate.alpha);
}

function drawPhotoHead(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement | null,
  centerX: number,
  centerY: number,
  radius: number,
  palette: CanvasPalette,
) {
  context.save();
  context.beginPath();
  context.arc(centerX, centerY, radius, 0, Math.PI * 2);
  context.clip();
  context.fillStyle = palette.skin;
  context.fillRect(centerX - radius, centerY - radius, radius * 2, radius * 2);
  if (image?.complete && image.naturalWidth > 0) {
    const cropSize = Math.min(image.naturalWidth, image.naturalHeight);
    const sourceX = (image.naturalWidth - cropSize) / 2;
    const sourceY = (image.naturalHeight - cropSize) / 2;
    context.drawImage(image, sourceX, sourceY, cropSize, cropSize, centerX - radius, centerY - radius, radius * 2, radius * 2);
  } else {
    context.fillStyle = palette.maroon;
    context.beginPath();
    context.arc(centerX, centerY - radius * 0.43, radius * 0.82, Math.PI, Math.PI * 2);
    context.fill();
    context.fillStyle = palette.foreground;
    context.beginPath();
    context.arc(centerX - 10, centerY, 3, 0, Math.PI * 2);
    context.arc(centerX + 10, centerY, 3, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = palette.foreground;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(centerX, centerY + 5, 9, 0.2, Math.PI - 0.2);
    context.stroke();
  }
  context.restore();
  context.beginPath();
  context.arc(centerX, centerY, radius + 3, 0, Math.PI * 2);
  context.lineWidth = 5;
  context.strokeStyle = palette.gold;
  context.stroke();
}

function getJumpOffset(lane: RunnerSimulation["state"]["bride"]) {
  if (lane.jumpRemainingMs <= 0) return 0;
  const progress = 1 - lane.jumpRemainingMs / JUMP_DURATION_MS;
  return Math.sin(progress * Math.PI) * 88;
}

function drawDust(
  context: CanvasRenderingContext2D,
  x: number,
  groundY: number,
  animationTime: number,
  palette: CanvasPalette,
  reduced: boolean,
) {
  context.save();
  context.fillStyle = palette.gold;
  const count = reduced ? 2 : 4;
  for (let index = 0; index < count; index += 1) {
    const age = (animationTime / 520 + index / count) % 1;
    context.globalAlpha = (1 - age) * 0.34;
    context.beginPath();
    context.arc(x - 20 - age * 82, groundY - 3 - age * 24, 3 + age * 9, 0, Math.PI * 2);
    context.fill();
  }
  context.restore();
}

function drawGajra(context: CanvasRenderingContext2D, x: number, y: number, palette: CanvasPalette) {
  context.save();
  context.translate(x, y);
  context.fillStyle = palette.cream;
  for (let petal = 0; petal < 5; petal += 1) {
    context.rotate((Math.PI * 2) / 5);
    context.beginPath();
    context.ellipse(0, -5, 3, 5, 0, 0, Math.PI * 2);
    context.fill();
  }
  context.fillStyle = palette.gold;
  context.beginPath();
  context.arc(0, 0, 2.5, 0, Math.PI * 2);
  context.fill();
  context.restore();
}

function drawOutfitGarland(context: CanvasRenderingContext2D, palette: CanvasPalette) {
  for (let index = 0; index < 7; index += 1) {
    const x = -30 + index * 10;
    const y = -163 + Math.abs(index - 3) * 3;
    drawFlower(context, x, y, 4.5, palette);
  }
}

function drawMojari(context: CanvasRenderingContext2D, x: number, y: number, palette: CanvasPalette) {
  context.fillStyle = palette.maroon;
  context.strokeStyle = palette.gold;
  context.lineWidth = 3;
  context.beginPath();
  context.moveTo(x - 14, y - 2);
  context.quadraticCurveTo(x + 5, y - 10, x + 21, y - 3);
  context.quadraticCurveTo(x + 27, y - 15, x + 17, y - 17);
  context.quadraticCurveTo(x + 18, y + 3, x - 14, y + 3);
  context.closePath();
  context.fill();
  context.stroke();
}

function drawCharacter(
  context: CanvasRenderingContext2D,
  role: PartnerRole,
  lane: RunnerSimulation["state"]["bride"],
  faceImage: HTMLImageElement | null,
  palette: CanvasPalette,
  x: number,
  baseY: number,
  reducedEffects: boolean,
  introPose?: IntroPose,
) {
  const jumping = lane.jumpRemainingMs > 0;
  const jumpProgress = jumping ? 1 - lane.jumpRemainingMs / JUMP_DURATION_MS : 0;
  const jumpOffset = getJumpOffset(lane);
  const stumble = lane.stumbleRemainingMs > 0;
  const runTime = lane.animationTimeMs;
  const swing = introPose ? 0 : Math.sin(runTime * 0.022) * 28;
  const bounce = jumping || lane.gateStopped ? 0 : -Math.abs(Math.sin(runTime * 0.022)) * 5;
  const squashX = jumping && jumpProgress > 0.8 ? 1.09 : jumping && jumpProgress < 0.16 ? 0.95 : 1;
  const squashY = jumping && jumpProgress > 0.8 ? 0.92 : jumping && jumpProgress < 0.16 ? 1.07 : 1;

  if (!jumping && !lane.gateStopped) drawDust(context, x, baseY, runTime, palette, reducedEffects);

  context.save();
  context.translate(x, baseY - jumpOffset + (introPose === "ready" ? 20 : 0));
  if (introPose === "ready") context.rotate(-0.14);
  context.scale(CHARACTER_SCALE * squashX, CHARACTER_SCALE * squashY);
  if (introPose === "ready") context.scale(1.06, 0.86);
  if (stumble) context.rotate(Math.sin(runTime * 0.045) * 0.12);

  if (role === "bride") {
    // The dupatta and braid sit behind the body and stream away from the run direction.
    const flutter = Math.sin(runTime * 0.012) * 15;
    context.fillStyle = palette.brideRed;
    context.strokeStyle = palette.gold;
    context.lineWidth = 6;
    context.globalAlpha = 0.88;
    context.beginPath();
    context.moveTo(-24, -180);
    context.quadraticCurveTo(-96, -184 + flutter, -150, -127 + flutter);
    context.quadraticCurveTo(-117, -92 + flutter, -88, -55 + flutter);
    context.quadraticCurveTo(-52, -107, -24, -180);
    context.closePath();
    context.fill();
    context.stroke();
    context.globalAlpha = 1;

    context.strokeStyle = palette.maroon;
    context.lineWidth = 24;
    context.beginPath();
    context.moveTo(-42, -230);
    context.quadraticCurveTo(-72, -164, -56 + Math.sin(runTime * 0.015) * 8, -68);
    context.stroke();
    for (let index = 0; index < 5; index += 1) {
      drawGajra(context, -55 - Math.sin(index * 0.8) * 8, -183 + index * 25, palette);
    }
  }

  context.lineCap = "round";
  context.lineWidth = 18;
  context.strokeStyle = palette.maroon;
  context.beginPath();
  context.moveTo(-18, -36);
  context.lineTo(-24 + swing * 0.65, -12);
  context.lineTo(-30 + swing, -2 - Math.max(0, swing) * 0.12);
  context.moveTo(18, -36);
  context.lineTo(26 - swing * 0.65, -12);
  context.lineTo(30 - swing, -2 - Math.max(0, -swing) * 0.12);
  context.stroke();
  if (role === "groom") {
    drawMojari(context, -30 + swing, -2 - Math.max(0, swing) * 0.12, palette);
    drawMojari(context, 30 - swing, -2 - Math.max(0, -swing) * 0.12, palette);
  }

  context.translate(0, bounce);
  if (role === "bride") {
    context.beginPath();
    context.moveTo(-35, -174);
    context.quadraticCurveTo(-64, -107, -88, -28);
    context.quadraticCurveTo(0, -8, 88, -28);
    context.quadraticCurveTo(64, -107, 35, -174);
    context.closePath();
    context.fillStyle = palette.brideRed;
    context.fill();
    context.strokeStyle = palette.gold;
    context.lineWidth = 10;
    context.beginPath();
    context.moveTo(-86, -28);
    context.quadraticCurveTo(0, -10, 86, -28);
    context.stroke();
    context.lineWidth = 3;
    for (const panelX of [-48, 0, 48]) {
      context.beginPath();
      context.moveTo(panelX * 0.45, -142);
      context.lineTo(panelX, -40);
      context.stroke();
    }
    for (const motifX of [-48, 0, 48]) {
      drawFlower(context, motifX, -60, 5, palette);
    }
    context.fillStyle = palette.maroon;
    context.beginPath();
    context.roundRect(-38, -194, 76, 62, 15);
    context.fill();
    context.strokeStyle = palette.gold;
    context.lineWidth = 6;
    context.beginPath();
    context.moveTo(-34, -184);
    context.lineTo(34, -184);
    context.moveTo(30, -188);
    context.quadraticCurveTo(74, -144, 83, -70);
    context.stroke();
  } else {
    context.fillStyle = palette.cream;
    context.strokeStyle = palette.gold;
    context.lineWidth = 5;
    context.beginPath();
    context.roundRect(-44, -200, 88, 166, 20);
    context.fill();
    context.stroke();
    context.strokeStyle = palette.maroon;
    context.lineWidth = 20;
    context.beginPath();
    context.moveTo(-28, -190);
    context.lineTo(24, -48);
    context.moveTo(29, -190);
    context.quadraticCurveTo(54, -126, 44, -57);
    context.stroke();
    context.strokeStyle = palette.gold;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(-30, -190);
    context.lineTo(22, -48);
    context.stroke();
    context.fillStyle = palette.gold;
    for (let button = 0; button < 5; button += 1) {
      context.beginPath();
      context.arc(2, -166 + button * 25, 4, 0, Math.PI * 2);
      context.fill();
    }
    context.fillStyle = palette.maroon;
    context.beginPath();
    context.moveTo(17, -157);
    context.lineTo(37, -157);
    context.lineTo(29, -174);
    context.closePath();
    context.fill();
  }

  drawOutfitGarland(context, palette);

  const leftHandX = -54 - swing * 0.6;
  const rightHandX = 54 + swing * 0.6;
  const handY = -112 + Math.abs(swing) * 0.2;
  context.strokeStyle = palette.skin;
  context.lineWidth = 15;
  context.beginPath();
  context.moveTo(-34, -168);
  context.lineTo(leftHandX, handY);
  context.moveTo(34, -168);
  context.lineTo(rightHandX, handY);
  context.stroke();

  for (const handX of [leftHandX, rightHandX]) {
    context.fillStyle = palette.skin;
    context.beginPath();
    context.arc(handX, handY, 10, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = palette.gold;
    context.lineWidth = 4;
    context.beginPath();
    context.arc(handX, handY - 7, 9, 0, Math.PI * 2);
    context.stroke();
    if (role === "bride") {
      context.strokeStyle = palette.maroon;
      context.lineWidth = 1.8;
      context.beginPath();
      context.arc(handX, handY, 5, 0, Math.PI * 2);
      context.moveTo(handX - 5, handY + 5);
      context.lineTo(handX + 5, handY - 5);
      context.stroke();
    }
  }

  drawPhotoHead(context, faceImage, 0, -238, 56, palette);

  if (role === "bride") {
    // Hair frames the circular portrait; jewellery remains visible over either photo or cartoon face.
    context.strokeStyle = palette.maroon;
    context.lineWidth = 11;
    context.beginPath();
    context.arc(0, -238, 54, Math.PI * 0.78, Math.PI * 1.45);
    context.arc(0, -238, 54, Math.PI * 1.55, Math.PI * 2.22);
    context.stroke();
    context.strokeStyle = palette.gold;
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(0, -296);
    context.lineTo(0, -263);
    context.stroke();
    context.fillStyle = palette.gold;
    context.beginPath();
    context.arc(0, -260, 6, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = palette.brideRed;
    context.beginPath();
    context.arc(0, -247, 3.5, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = palette.gold;
    context.lineWidth = 3;
    context.beginPath();
    context.arc(49, -229, 9, 0, Math.PI * 2);
    context.moveTo(50, -239);
    context.quadraticCurveTo(60, -259, 46, -274);
    context.stroke();
  } else {
    // Maroon-and-gold safa, with a kalgi and a short feather above the photo circle.
    context.fillStyle = palette.maroon;
    context.strokeStyle = palette.gold;
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(-58, -272);
    context.quadraticCurveTo(-55, -315, -13, -319);
    context.quadraticCurveTo(37, -327, 60, -280);
    context.quadraticCurveTo(10, -292, -58, -272);
    context.closePath();
    context.fill();
    context.stroke();
    context.lineWidth = 3;
    for (const offset of [-28, 0, 28]) {
      context.beginPath();
      context.moveTo(offset - 15, -309);
      context.quadraticCurveTo(offset, -287, offset + 18, -286);
      context.stroke();
    }
    context.fillStyle = palette.marigold;
    context.beginPath();
    context.arc(22, -310, 8, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = palette.gold;
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(23, -316);
    context.quadraticCurveTo(44, -340, 31, -351);
    context.stroke();
    drawGajra(context, 22, -310, palette);
  }

  if (introPose === "prepare") {
    context.strokeStyle = palette.skin; context.lineWidth = 14; context.lineCap = "round";
    context.beginPath();
    if (role === "groom") { context.moveTo(38, -90); context.lineTo(64, -185); context.lineTo(25, -250); }
    else { context.moveTo(38, -90); context.lineTo(67, -35); context.lineTo(48, -52); }
    context.stroke();
  }
  if (stumble) {
    context.font = '700 38px "DM Sans", sans-serif';
    context.fillStyle = palette.marigold;
    context.textAlign = "center";
    context.fillText("✦", -86, -270);
    context.fillText("✦", 82, -294);
  }
  context.restore();
}

function drawRoleLabel(
  context: CanvasRenderingContext2D,
  name: string,
  lane: RunnerSimulation["state"]["bride"],
  baseY: number,
  palette: CanvasPalette,
) {
  const y = baseY - getJumpOffset(lane) - 222;
  context.fillStyle = palette.maroon;
  context.beginPath();
  context.roundRect(PLAYER_X - 66, y, 132, 32, 16);
  context.fill();
  context.strokeStyle = palette.gold;
  context.lineWidth = 2;
  context.stroke();
  context.font = '700 17px "DM Sans", sans-serif';
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillStyle = palette.cream;
  context.fillText(name, PLAYER_X, y + 16, 118);
}

function drawForegroundPetals(
  context: CanvasRenderingContext2D,
  laneTop: number,
  worldTime: number,
  palette: CanvasPalette,
  reduced: boolean,
) {
  const count = reduced ? 5 : 12;
  context.save();
  for (let index = 0; index < count; index += 1) {
    const travel = (worldTime * (0.11 + (index % 3) * 0.025) + index * 233) % (RUNNER_LOGICAL_WIDTH + 240);
    const x = RUNNER_LOGICAL_WIDTH + 120 - travel;
    const y = laneTop + 115 + ((index * 71) % 340) + Math.sin(worldTime * 0.003 + index) * 25;
    context.translate(x, y);
    context.rotate(worldTime * 0.002 + index);
    context.globalAlpha = 0.35 + (index % 3) * 0.15;
    context.fillStyle = index % 2 === 0 ? palette.marigold : palette.brideRed;
    context.beginPath();
    context.ellipse(0, 0, 8, 4, 0, 0, Math.PI * 2);
    context.fill();
    context.setTransform(1, 0, 0, 1, 0, 0);
  }
  context.restore();
}

function drawMiniHead(
  context: CanvasRenderingContext2D,
  image: HTMLImageElement | null,
  role: PartnerRole,
  x: number,
  y: number,
  palette: CanvasPalette,
) {
  context.save();
  context.beginPath();
  context.arc(x, y, 15, 0, Math.PI * 2);
  context.clip();
  context.fillStyle = palette.skin;
  context.fillRect(x - 15, y - 15, 30, 30);
  if (image?.complete && image.naturalWidth > 0) {
    const crop = Math.min(image.naturalWidth, image.naturalHeight);
    context.drawImage(image, (image.naturalWidth - crop) / 2, (image.naturalHeight - crop) / 2, crop, crop, x - 15, y - 15, 30, 30);
  } else {
    context.fillStyle = palette.maroon;
    context.font = '700 15px "DM Sans", sans-serif';
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(role === "bride" ? "B" : "G", x, y + 1);
  }
  context.restore();
  context.strokeStyle = palette.gold;
  context.lineWidth = 3;
  context.beginPath();
  context.arc(x, y, 16, 0, Math.PI * 2);
  context.stroke();
}

function formatCountdown(seconds: number) {
  const safeSeconds = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(safeSeconds / 60)}:${String(safeSeconds % 60).padStart(2, "0")}`;
}

function drawTopBar(
  context: CanvasRenderingContext2D,
  simulation: RunnerSimulation,
  config: GameConfigDraft,
  roomCode: string,
  bridePhoto: HTMLImageElement | null,
  groomPhoto: HTMLImageElement | null,
  palette: CanvasPalette,
) {
  const state = simulation.state;
  context.save();
  context.globalAlpha = 0.92;
  context.fillStyle = palette.maroon;
  context.fillRect(0, 0, RUNNER_LOGICAL_WIDTH, TOP_BAR_HEIGHT);
  context.restore();
  context.fillStyle = palette.gold;
  context.fillRect(0, TOP_BAR_HEIGHT - 3, RUNNER_LOGICAL_WIDTH, 3);

  context.textAlign = "left";
  context.fillStyle = palette.cream;
  context.font = '600 29px "Cormorant Garamond", serif';
  context.fillText(`${config.groomName || "Yuvraj"} & ${config.brideName || "Prakriti"}`, 30, 34);
  context.fillStyle = palette.gold;
  context.font = '600 14px "DM Sans", sans-serif';
  context.fillText(`LOVE STORY RUNNER  •  ROOM ${roomCode}`, 31, 59);

  const left = 560;
  const centre = 910;
  const right = 1260;
  const lineY = 29;
  context.strokeStyle = palette.gold;
  context.lineWidth = 4;
  context.beginPath();
  context.moveTo(left, lineY);
  context.lineTo(right, lineY);
  context.stroke();
  for (const gate of state.gateProgress) {
    const ratio = gate / 100;
    for (const x of [left + (centre - left) * ratio, right - (right - centre) * ratio]) {
      context.fillStyle = palette.cream;
      context.beginPath();
      context.arc(x, lineY, 4, 0, Math.PI * 2);
      context.fill();
    }
  }
  context.fillStyle = palette.marigold;
  context.beginPath();
  context.arc(centre, lineY, 13, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = palette.maroon;
  context.font = '700 15px "DM Sans", sans-serif';
  context.textAlign = "center";
  context.fillText("M", centre, lineY + 5);
  drawMiniHead(context, bridePhoto, "bride", left + (centre - left) * (state.bride.progress / 100), lineY, palette);
  drawMiniHead(context, groomPhoto, "groom", right - (right - centre) * (state.groom.progress / 100), lineY, palette);

  const averageProgress = (state.bride.progress + state.groom.progress) / 2;
  const secondsLeft = ((100 - averageProgress) / 100) * (getRunDurationMs(state.gateProgress.length) / 1_000);
  context.fillStyle = palette.cream;
  context.font = '600 16px "DM Sans", sans-serif';
  context.fillText(averageProgress >= 99.9 ? "Welcome to the Mandap" : `Mandap in ${formatCountdown(secondsLeft)}`, centre, 62);

  context.textAlign = "right";
  context.fillStyle = palette.cream;
  context.font = '700 22px "DM Sans", sans-serif';
  context.fillText(state.score.toLocaleString(), 1810, 32);
  context.fillStyle = palette.gold;
  context.font = '600 12px "DM Sans", sans-serif';
  context.fillText("SCORE", 1810, 53);
  for (let index = 0; index < 3; index += 1) {
    drawHeart(context, 1840 + index * 24, 29, 13, index < state.hearts ? palette.marigold : palette.secondary);
  }
  if (state.hearts > 3) {
    context.fillStyle = palette.cream;
    context.font = '700 17px "DM Sans", sans-serif';
    context.fillText(`× ${state.hearts}`, 1900, 64);
  }
  if (state.boostRemainingMs > 0) {
    context.textAlign = "center";
    context.fillStyle = palette.marigold;
    context.font = '700 15px "DM Sans", sans-serif';
    context.fillText(`DHOL BOOST ${(state.boostRemainingMs / 1_000).toFixed(1)}s`, 1480, 59);
  }
}

function spawnConfetti(
  particles: ConfettiPiece[],
  x: number,
  y: number,
  count: number,
  palette: CanvasPalette,
  fireworks = false,
) {
  const colors = [palette.marigold, palette.gold, palette.brideRed, palette.maroon, palette.cream];
  for (let index = 0; index < count; index += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = fireworks ? 3 + Math.random() * 8 : 2 + Math.random() * 8;
    const colorIndex = Math.floor(Math.random() * colors.length);
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - (fireworks ? 1 : 4),
      life: fireworks ? 1_800 + Math.random() * 1_300 : 1_900 + Math.random() * 1_600,
      rotation: Math.random() * Math.PI,
      rotationSpeed: (Math.random() - 0.5) * 0.25,
      size: fireworks ? 5 + Math.random() * 8 : 8 + Math.random() * 12,
      color: colors[colorIndex] ?? palette.marigold,
      round: Math.random() > 0.55,
    });
  }
}

function drawParticles(context: CanvasRenderingContext2D, particles: ConfettiPiece[], deltaMs: number) {
  for (let index = particles.length - 1; index >= 0; index -= 1) {
    const particle = particles[index];
    if (!particle) continue;
    const seconds = deltaMs / 16.67;
    particle.x += particle.vx * seconds;
    particle.y += particle.vy * seconds;
    particle.vy += 0.13 * seconds;
    particle.life -= deltaMs;
    particle.rotation += particle.rotationSpeed * seconds;
    if (particle.life <= 0 || particle.y > RUNNER_LOGICAL_HEIGHT + 50) {
      particles.splice(index, 1);
      continue;
    }
    context.save();
    context.translate(particle.x, particle.y);
    context.rotate(particle.rotation);
    context.fillStyle = particle.color;
    if (particle.round) {
      context.beginPath();
      context.arc(0, 0, particle.size / 2, 0, Math.PI * 2);
      context.fill();
    } else {
      context.fillRect(-particle.size / 2, -particle.size / 2, particle.size, particle.size * 0.62);
    }
    context.restore();
  }
}

function drawSpeedEffects(
  context: CanvasRenderingContext2D,
  laneTop: number,
  worldTime: number,
  palette: CanvasPalette,
) {
  context.save();
  context.strokeStyle = palette.gold;
  context.lineWidth = 3;
  context.globalAlpha = 0.48;
  for (let index = 0; index < 16; index += 1) {
    const x = (index * 173 + worldTime * 0.6) % RUNNER_LOGICAL_WIDTH;
    const y = laneTop + 120 + ((index * 67) % 280);
    context.beginPath();
    context.moveTo(x, y);
    context.lineTo(x - 80 - (index % 3) * 30, y);
    context.stroke();
  }
  context.restore();
}

function drawFrame(
  context: CanvasRenderingContext2D,
  simulation: RunnerSimulation,
  config: GameConfigDraft,
  roomCode: string,
  palette: CanvasPalette,
  backgroundImage: HTMLImageElement,
  finaleImage: HTMLImageElement,
  bridePhoto: HTMLImageElement | null,
  groomPhoto: HTMLImageElement | null,
  elapsed: number,
  deltaMs: number,
  particles: ConfettiPiece[],
  reducedEffects: boolean,
  countdown: string | null,
) {
  const state = simulation.state;
  context.fillStyle = palette.background;
  context.fillRect(0, 0, RUNNER_LOGICAL_WIDTH, RUNNER_LOGICAL_HEIGHT);

  if (state.status === "complete") {
    if (finaleImage.complete && finaleImage.naturalWidth > 0) {
      context.drawImage(finaleImage, 0, 0, RUNNER_LOGICAL_WIDTH, RUNNER_LOGICAL_HEIGHT);
    }
    drawCharacter(context, "bride", state.bride, bridePhoto, palette, 850, 887, reducedEffects);
    drawCharacter(context, "groom", state.groom, groomPhoto, palette, 1_080, 887, reducedEffects);
    drawParticles(context, particles, deltaMs);
    return;
  }

  const boosted = state.boostRemainingMs > 0;
  if (boosted) {
    const strength = Math.min(1, state.boostRemainingMs / 450);
    context.translate(Math.sin(elapsed * 0.11) * 5 * strength, Math.cos(elapsed * 0.14) * 3 * strength);
  }

  const laneRoles: PartnerRole[] = ["bride", "groom"];
  laneRoles.forEach((role, laneIndex) => {
    const laneTop = laneIndex * RUNNER_LANE_HEIGHT;
    const lane = state[role];
    const groundY = laneTop + GROUND_OFFSET;
    drawLaneBackground(context, backgroundImage, laneTop, lane.animationTimeMs, laneIndex, palette);
    if (lane.progress >= 85) {
      const approach = Math.min(1, (100 - lane.progress) / 15);
      const mandapX = PLAYER_X + approach * (RUNNER_LOGICAL_WIDTH - PLAYER_X - 110);
      drawMandap(context, mandapX, groundY, palette);
    }
    drawTrackItems(context, laneTop, lane.progress, simulation.track, lane, palette, lane.animationTimeMs);
    if (boosted) drawSpeedEffects(context, laneTop, lane.animationTimeMs, palette);
    drawCharacter(
      context,
      role,
      lane,
      role === "bride" ? bridePhoto : groomPhoto,
      palette,
      PLAYER_X,
      groundY,
      reducedEffects,
    );
    drawRoleLabel(
      context,
      role === "bride" ? config.brideName || "Prakriti" : config.groomName || "Yuvraj",
      lane,
      groundY,
      palette,
    );
    drawForegroundPetals(context, laneTop, lane.animationTimeMs, palette, reducedEffects);
    if (lane.hitReaction && lane.hitReactionRemainingMs > 0) {
      drawComicBubble(context, lane.hitReaction, PLAYER_X, laneTop + 86, palette, 520, undefined, PLAYER_X);
    } else if (lane.clearReaction && lane.clearReactionRemainingMs > 0) {
      drawComicBubble(context, lane.clearReaction, PLAYER_X, laneTop + 86, palette, 520, palette.gold, PLAYER_X);
    }
    if (lane.gateStopped && state.gatePopupRemainingMs === 0) {
      context.save();
      context.globalAlpha = 0.9;
      context.fillStyle = palette.card;
      context.beginPath();
      context.roundRect(1_350, laneTop + 310, 360, 90, 18);
      context.fill();
      context.restore();
      context.font = '700 25px "DM Sans", sans-serif';
      context.fillStyle = palette.maroon;
      context.textAlign = "center";
      context.fillText("Waiting for partner", 1_530, laneTop + 362, 330);
    }
  });

  context.setTransform(1, 0, 0, 1, 0, 0);
  context.fillStyle = palette.maroon;
  context.fillRect(0, RUNNER_LANE_HEIGHT - 4, RUNNER_LOGICAL_WIDTH, 8);
  context.fillStyle = palette.gold;
  context.fillRect(0, RUNNER_LANE_HEIGHT, RUNNER_LOGICAL_WIDTH, 3);
  drawParticles(context, particles, deltaMs);
  drawTopBar(context, simulation, config, roomCode, bridePhoto, groomPhoto, palette);

  if (state.fufa.phase !== "pending" && state.fufa.phase !== "done") {
    const blessing = state.fufa.phase === "blessing";
    context.save();
    context.globalAlpha = 0.38;
    context.fillStyle = palette.maroon;
    context.fillRect(0, TOP_BAR_HEIGHT, RUNNER_LOGICAL_WIDTH, RUNNER_LOGICAL_HEIGHT - TOP_BAR_HEIGHT);
    context.globalAlpha = 1;
    drawWeddingObstacle(context, 0, 960, 918, state.fufa.elapsedMs, palette, 3.3, blessing);
    context.fillStyle = palette.maroon;
    context.beginPath(); context.roundRect(590, 126, 740, 70, 8); context.fill();
    context.fillStyle = palette.gold;
    context.font = '700 35px "DM Sans", sans-serif';
    context.textAlign = "center"; context.textBaseline = "middle";
    context.fillText(blessing ? "Fufa’s Blessing  ·  +3 hearts" : "Fufa is angry!", 960, 161);
    drawComicBubble(context, blessing ? "Chalo, aashirwad hai!" : state.fufa.phase === "grumble" ? "Theek hai, theek hai" : "Dono saath mein koodo!", 960, 251, palette, 610);
    if (state.fufa.phase === "angry") {
      context.fillStyle = palette.cream;
      context.font = '700 22px "DM Sans", sans-serif';
      context.fillText(`JUMP TOGETHER  ·  ${Math.max(0, (4000 - state.fufa.elapsedMs) / 1000).toFixed(1)}s`, 960, 1000);
      for (const [index, role] of (["bride", "groom"] as const).entries()) {
        context.fillStyle = state.fufa.jumps[role] !== null && state.fufa.elapsedMs - (state.fufa.jumps[role] ?? 0) <= 600 ? palette.gold : palette.cream;
        context.beginPath(); context.arc(910 + index * 100, 950, 13, 0, Math.PI * 2); context.fill();
      }
    }
    context.restore();
    if (blessing) {
      for (let i = 0; i < (reducedEffects ? 18 : 40); i++) {
        const x = 240 + ((i * 173 + Math.sin(i) * 50) % 1440);
        const y = 200 + ((state.fufa.elapsedMs * 0.22 + i * 89) % 820);
        drawFlower(context, x, y, 9 + i % 6, palette);
      }
    }
  }

  if (countdown) {
    context.save();
    context.fillStyle = palette.maroon;
    context.globalAlpha = 0.28;
    context.fillRect(0, TOP_BAR_HEIGHT, RUNNER_LOGICAL_WIDTH, RUNNER_LOGICAL_HEIGHT - TOP_BAR_HEIGHT);
    context.globalAlpha = 0.96;
    context.beginPath();
    context.arc(RUNNER_LOGICAL_WIDTH / 2, RUNNER_LOGICAL_HEIGHT / 2, 116, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = palette.gold;
    context.lineWidth = 8;
    context.stroke();
    context.fillStyle = palette.cream;
    context.font = countdown === "GO!" ? '700 88px "DM Sans", sans-serif' : '700 112px "DM Sans", sans-serif';
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(countdown, RUNNER_LOGICAL_WIDTH / 2, RUNNER_LOGICAL_HEIGHT / 2 + 4);
    context.restore();
  }
}

function ease(value: number) {
  const v = Math.max(0, Math.min(1, value));
  return v * v * (3 - 2 * v);
}

function drawGarlandRing(context: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, palette: CanvasPalette) {
  context.save();
  context.strokeStyle = palette.marigold;
  context.lineWidth = 9;
  context.beginPath();
  context.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  context.stroke();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    drawFlower(context, cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, 7, palette);
  }
  context.restore();
}

interface FinaleAssets {
  backgroundImage: HTMLImageElement;
  finaleImage: HTMLImageElement;
  bridePhoto: HTMLImageElement | null;
  groomPhoto: HTMLImageElement | null;
  milestonePhotos: (HTMLImageElement | null)[];
}

function formatFinaleDate(weddingDate: string) {
  const [year, month, day] = weddingDate.split("-");
  return year && month && day ? `${Number(day)}-${Number(month)}-${year}` : "2-12-2026";
}

function drawFinale(
  context: CanvasRenderingContext2D,
  simulation: RunnerSimulation,
  config: GameConfigDraft,
  palette: CanvasPalette,
  assets: FinaleAssets,
  rawT: number,
  deltaMs: number,
  particles: ConfettiPiece[],
  reducedEffects: boolean,
  heartsCollected: number,
) {
  // Choreography was authored for 20s; compress it into the shorter finale.
  const t = rawT * (20_000 / FINALE_SEQUENCE_MS);
  const state = simulation.state;
  const W = RUNNER_LOGICAL_WIDTH;
  const H = RUNNER_LOGICAL_HEIGHT;
  const still = (role: PartnerRole, walking: boolean) => ({
    ...state[role],
    jumpRemainingMs: 0,
    stumbleRemainingMs: 0,
    gateStopped: !walking,
    animationTimeMs: walking ? t : 0,
  });
  const merge = ease((t - 2_500) / 2_500);

  // 1–2: walk to the arch, then the lanes slide together.
  if (t < 5_000) {
    const walk = ease(t / 2_000);
    (["bride", "groom"] as const).forEach((role, laneIndex) => {
      const laneTop = laneIndex * RUNNER_LANE_HEIGHT;
      const groundY = laneTop + GROUND_OFFSET;
      context.save();
      context.globalAlpha = 1 - merge;
      context.translate(0, (laneIndex === 0 ? 1 : -1) * merge * (RUNNER_LANE_HEIGHT / 2));
      context.beginPath();
      context.rect(0, laneTop, W, RUNNER_LANE_HEIGHT);
      context.clip();
      drawLaneBackground(context, assets.backgroundImage, laneTop, 0, laneIndex, palette);
      drawMandap(context, 820, groundY, palette);
      drawCharacter(context, role, still(role, walk < 1), role === "bride" ? assets.bridePhoto : assets.groomPhoto, palette, PLAYER_X + walk * 400, groundY, reducedEffects);
      context.restore();
    });
    context.save();
    context.globalAlpha = merge;
    if (assets.finaleImage.complete && assets.finaleImage.naturalWidth > 0) context.drawImage(assets.finaleImage, 0, 0, W, H);
    context.restore();
    const slide = merge * (W / 2);
    context.fillStyle = palette.maroon;
    context.fillRect(-slide, RUNNER_LANE_HEIGHT - 4, W / 2, 8);
    context.fillRect(W / 2 + slide, RUNNER_LANE_HEIGHT - 4, W / 2, 8);
    context.fillStyle = palette.gold;
    context.fillRect(-slide, RUNNER_LANE_HEIGHT + 4, W / 2, 3);
    context.fillRect(W / 2 + slide, RUNNER_LANE_HEIGHT + 4, W / 2, 3);
    drawParticles(context, particles, deltaMs);
    return;
  }

  if (assets.finaleImage.complete && assets.finaleImage.naturalWidth > 0) context.drawImage(assets.finaleImage, 0, 0, W, H);
  else {
    context.fillStyle = palette.cream;
    context.fillRect(0, 0, W, H);
  }

  // 3: walk in from both sides, varmala, hug.
  const groundY = 880;
  const scale = 1.45;
  const walkIn = ease((t - 5_000) / 3_500);
  const hug = ease((t - 11_000) / 900) * (1 - ease((t - 13_500) / 900));
  const brideX = -120 + walkIn * (870 + 120) + hug * 32;
  const groomX = W + 120 - walkIn * (W + 120 - 1_050) - hug * 32;
  const walking = t < 8_500;
  for (const [role, x, lean] of [["bride", brideX, 0.12], ["groom", groomX, -0.12]] as const) {
    context.save();
    context.translate(x, groundY);
    context.rotate(lean * hug);
    context.scale(scale, scale);
    context.translate(-x, -groundY);
    drawCharacter(context, role, still(role, walking), role === "bride" ? assets.bridePhoto : assets.groomPhoto, palette, x, groundY, reducedEffects);
    context.restore();
  }

  // Varmala: each garland rises from the giver's hands, over the partner's head, onto their neck.
  const exchange = (start: number, fromX: number, toX: number) => {
    const p = ease((t - start) / 1_300);
    if (t < start) return;
    const x = fromX + (toX - fromX) * p;
    const lift = Math.sin(p * Math.PI) * 190;
    const y = groundY - 160 * scale - lift + p * (40 * scale);
    drawGarlandRing(context, x, y, 46, 22 + p * 18, palette);
  };
  if (t >= 8_700) {
    exchange(8_700, brideX, groomX);
    exchange(9_800, groomX, brideX);
  }
  if (hug > 0.3) {
    for (let i = 0; i < 4; i++) {
      const rise = ((t - 11_000) * 0.08 + i * 40) % 160;
      drawHeart(context, 930 + (i - 1.5) * 50, groundY - 360 - rise, 22, palette.brideRed);
    }
  }

  // 4: petals, title, date, message.
  if (t >= 11_500) {
    const petalCount = reducedEffects ? 20 : 46;
    for (let i = 0; i < petalCount; i++) {
      const x = (i * 211 + Math.sin(t * 0.001 + i) * 60) % W;
      const y = ((t - 11_500) * 0.16 + i * 97) % (H + 40) - 20;
      drawFlower(context, x, y, 7 + (i % 5), palette);
    }
    const a = ease((t - 12_000) / 1_200);
    context.save();
    context.globalAlpha = a;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = "rgba(255, 248, 235, 0.82)";
    context.beginPath();
    context.roundRect(440, 70, 1_040, 300, 28);
    context.fill();
    context.strokeStyle = palette.gold;
    context.lineWidth = 4;
    context.stroke();
    context.fillStyle = palette.maroon;
    context.font = '600 112px "Cormorant Garamond", Georgia, serif';
    context.fillText(`${config.groomName || "Yuvraj"} & ${config.brideName || "Prakriti"}`, W / 2, 160, 980);
    context.fillStyle = palette.marigold;
    context.font = '700 34px "DM Sans", sans-serif';
    context.fillText(formatFinaleDate(config.weddingDate), W / 2, 238);
    context.fillStyle = palette.maroon;
    context.font = 'italic 600 40px "Cormorant Garamond", Georgia, serif';
    context.fillText(config.finaleMessage || "And so, their best adventure began.", W / 2, 310, 980);
    context.restore();
  }

  // 5: milestone photo montage, then score and hearts.
  if (t >= 14_500) {
    const a = ease((t - 14_500) / 1_500);
    const photos = config.milestones.slice(0, 8);
    const size = 120;
    const gap = 22;
    const total = photos.length * size + Math.max(0, photos.length - 1) * gap;
    context.save();
    context.globalAlpha = a;
    context.fillStyle = "rgba(90, 20, 30, 0.72)";
    context.fillRect(0, H - 170, W, 170);
    photos.forEach((milestone, index) => {
      const x = (W - total) / 2 + index * (size + gap);
      const y = H - 158 + (1 - a) * 30;
      const image = assets.milestonePhotos[index];
      context.save();
      context.beginPath();
      context.roundRect(x, y, size, size, 12);
      context.fillStyle = palette.cream;
      context.fill();
      context.clip();
      if (image?.complete && image.naturalWidth > 0) {
        const ratio = Math.max(size / image.naturalWidth, size / image.naturalHeight);
        const w = image.naturalWidth * ratio;
        const h = image.naturalHeight * ratio;
        context.drawImage(image, x + (size - w) / 2, y + (size - h) / 2, w, h);
      } else {
        drawFlower(context, x + size / 2, y + size / 2 - 10, 22, palette);
      }
      context.restore();
      context.strokeStyle = palette.gold;
      context.lineWidth = 3;
      context.beginPath();
      context.roundRect(x, y, size, size, 12);
      context.stroke();
      context.fillStyle = palette.cream;
      context.font = '700 15px "DM Sans", sans-serif';
      context.textAlign = "center";
      context.fillText(`${milestone.title} · ${milestone.year}`, x + size / 2, y + size + 2 > H - 4 ? H - 6 : y + size + 2, size + gap - 4);
    });
    context.restore();
  }
  if (t >= 16_500) {
    const a = ease((t - 16_500) / 1_000);
    context.save();
    context.globalAlpha = a;
    context.fillStyle = palette.maroon;
    context.beginPath();
    context.roundRect(W / 2 - 330, 392, 660, 74, 37);
    context.fill();
    context.strokeStyle = palette.gold;
    context.lineWidth = 3;
    context.stroke();
    context.fillStyle = palette.cream;
    context.font = '700 32px "DM Sans", sans-serif';
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(`Final score ${state.score}   ·   ♥ ${heartsCollected} hearts collected`, W / 2, 430, 620);
    context.restore();
  }

  drawParticles(context, particles, deltaMs);

  // 6: gentle closing card. Stays on screen until the host chooses Play again.
  if (rawT >= FINALE_FOREVER_MS) {
    const a = ease((rawT - FINALE_FOREVER_MS) / 2_000);
    context.save();
    context.globalAlpha = a * 0.55;
    context.fillStyle = palette.maroon;
    context.fillRect(0, 0, W, H);
    context.globalAlpha = a;
    context.fillStyle = palette.cream;
    context.beginPath();
    context.roundRect(W / 2 - 460, H / 2 - 190, 920, 380, 32);
    context.fill();
    context.strokeStyle = palette.gold;
    context.lineWidth = 5;
    context.stroke();
    drawFlower(context, W / 2, H / 2 - 120, 22, palette);
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillStyle = palette.maroon;
    context.font = 'italic 600 92px "Cormorant Garamond", Georgia, serif';
    context.fillText("Forever begins here", W / 2, H / 2 - 10, 860);
    context.fillStyle = palette.marigold;
    context.font = '700 30px "DM Sans", sans-serif';
    context.fillText(`${config.groomName || "Yuvraj"} & ${config.brideName || "Prakriti"}  ·  ${formatFinaleDate(config.weddingDate)}`, W / 2, H / 2 + 90, 860);
    context.restore();
  }
}

export const RunnerCanvas = forwardRef<RunnerCanvasHandle, RunnerCanvasProps>(function RunnerCanvas(
  { roomCode, config, practiceBots, onState, onMilestone, onHeartsRefilled, onSoundEffect, onFinale, onQuiz, onGo },
  ref,
) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simulationRef = useRef<RunnerSimulation | null>(null);
  const particlesRef = useRef<ConfettiPiece[]>([]);
  const openingRef = useRef<OpeningSequence | null>(null);
  const finaleSentRef = useRef(false);
  const finaleStartedAtRef = useRef<number | null>(null);
  const heartsCollectedRef = useRef(0);
  const callbackRefs = useRef({ onState, onMilestone, onHeartsRefilled, onSoundEffect, onFinale, onQuiz, onGo });
  const botRef = useRef(practiceBots);

  useEffect(() => {
    callbackRefs.current = { onState, onMilestone, onHeartsRefilled, onSoundEffect, onFinale, onQuiz, onGo };
  }, [onGo, onFinale, onHeartsRefilled, onMilestone, onSoundEffect, onState, onQuiz]);

  useEffect(() => {
    botRef.current = practiceBots;
  }, [practiceBots]);

  useImperativeHandle(
    ref,
    () => ({
      jump: (role) => {
        const simulation = simulationRef.current;
        if (simulation) openingRef.current?.jump(simulation, role, performance.now());
      },
      answer: (role, questionId, optionIndex) => {
        const simulation = simulationRef.current;
        return simulation ? openingRef.current?.answer(simulation, role, questionId, optionIndex, performance.now()) ?? false : false;
      },
      skipIntro: () => openingRef.current?.skip(performance.now()),
      skipQuestion: () => simulationRef.current?.skipQuestion(),
      pause: () => {
        const simulation = simulationRef.current;
        if (!simulation) return;
        simulation.pause();
        callbackRefs.current.onState(simulation.getGameState());
      },
      resume: () => {
        const simulation = simulationRef.current;
        if (!simulation) return;
        simulation.resume();
        callbackRefs.current.onState(simulation.getGameState());
      },
      skipToNextMilestone: () => {
        const simulation = simulationRef.current;
        if (!simulation) return;
        simulation.skipToNextMilestone();
        callbackRefs.current.onState(simulation.getGameState());
      },
      restart: () => {
        const simulation = simulationRef.current;
        if (!simulation) return;
        simulation.restart();
        particlesRef.current.length = 0;
        openingRef.current = new OpeningSequence(performance.now(), false);
        finaleSentRef.current = false;
        finaleStartedAtRef.current = null;
        heartsCollectedRef.current = 0;
        callbackRefs.current.onState(simulation.getGameState());
      },
    }),
    [],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;

    const palette = readPalette();
    const backgroundImage = loadImage(runnerBackground);
    const finaleImage = loadImage(mandapBackground);
    const bridePhotoUrl = config.brideFacePhoto ? getPublicMediaUrl(config.brideFacePhoto) : null;
    const groomPhotoUrl = config.groomFacePhoto ? getPublicMediaUrl(config.groomFacePhoto) : null;
    const bridePhoto = bridePhotoUrl ? loadImage(bridePhotoUrl) : null;
    const groomPhoto = groomPhotoUrl ? loadImage(groomPhotoUrl) : null;
    const simulation = new RunnerSimulation(roomCode, config, botRef.current);
    simulationRef.current = simulation;
    const particles: ConfettiPiece[] = [];
    particlesRef.current = particles;
    const milestonePhotos = config.milestones.map((milestone) => {
      const url = milestone.photoPath ? getPublicMediaUrl(milestone.photoPath) : null;
      return url ? loadImage(url) : null;
    });
    openingRef.current = null;
    const introCards = resolveIntroCards(config);
    const introTransition = document.createElement("canvas");
    introTransition.width = RUNNER_LOGICAL_WIDTH;
    introTransition.height = RUNNER_LOGICAL_HEIGHT;
    const introTransitionContext = introTransition.getContext("2d");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let lastIntroCard = -1;
    let goSent = false;
    finaleSentRef.current = false;
    finaleStartedAtRef.current = null;
    heartsCollectedRef.current = 0;
    let frameId = 0;
    let lastFrame = 0;
    let lastStateSentAt = 0;
    let heartRestoredAt: number | null = null;
    let lastFireworkAt = 0;
    let fpsWindowStart = 0;
    let fpsFrames = 0;
    let reduceEffects = false;
    let finaleBurstDone = false;
    let lastQuizSignature = "";

    const loop = (time: number) => {
      const delta = lastFrame === 0 ? 0 : Math.min(time - lastFrame, 50);
      lastFrame = time;
      if (fpsWindowStart === 0) fpsWindowStart = time;
      fpsFrames += 1;
      if (time - fpsWindowStart >= 1_000) {
        const fps = (fpsFrames * 1_000) / (time - fpsWindowStart);
        if (fps < 50) reduceEffects = true;
        else if (fps > 56) reduceEffects = false;
        fpsWindowStart = time;
        fpsFrames = 0;
      }

      if (!openingRef.current) openingRef.current = new OpeningSequence(time);
      const opening = openingRef.current;
      const phase = opening.phase(time);
      canvas.dataset["opening"] = phase;
      const inIntro = phase === "intro";
      const countdownElapsed = opening.countdownElapsed(time);
      const countingDown = phase === "countdown";
      if (countingDown && countdownElapsed >= 2_250 && !goSent) {
        goSent = true;
        callbackRefs.current.onGo?.();
      }
      if (phase === "running" && !goSent) { goSent = true; callbackRefs.current.onGo?.(); }
      const currentCard = opening.cardAt(time);
      canvas.dataset["storyCard"] = String(currentCard.index);
      canvas.dataset["storyElapsed"] = String(Math.floor(currentCard.elapsedMs));
      if (inIntro && currentCard.index !== lastIntroCard) {
        lastIntroCard = currentCard.index;
        callbackRefs.current.onSoundEffect("dhol");
        if (currentCard.index === introCards.length - 1) callbackRefs.current.onSoundEffect("shehnai");
      }
      const countdown = countingDown
        ? countdownElapsed < 750
          ? "3"
          : countdownElapsed < 1_500
            ? "2"
            : countdownElapsed < 2_250
              ? "1"
              : "GO!"
        : null;

      simulation.practiceBots = botRef.current;
      const events = opening.advance(simulation, time, delta) ?? { milestone: null, heartsRefilled: null, finale: false, heartCollected: false, heartRestored: false, flowerCollected: false, dholCollected: false, stumbled: false, blessing: false, cleared: false, question: null, quizResult: null };
      if (inIntro || countingDown) {
        simulation.state.bride.jumpRemainingMs = 0;
        simulation.state.groom.jumpRemainingMs = 0;
      }
      if (events.milestone) {
        spawnConfetti(particles, RUNNER_LOGICAL_WIDTH / 2, RUNNER_LOGICAL_HEIGHT / 2, reduceEffects ? 34 : 90, palette);
        callbackRefs.current.onMilestone(events.milestone);
      }
      if (events.question) callbackRefs.current.onSoundEffect("milestone");
      if (events.quizResult?.outcome === "both") {
        spawnConfetti(particles, RUNNER_LOGICAL_WIDTH / 2, RUNNER_LOGICAL_HEIGHT / 2, reduceEffects ? 40 : 110, palette);
        callbackRefs.current.onSoundEffect("milestone");
      }
      const quiz = simulation.state.quiz;
      const quizSignature = quiz
        ? `${quiz.questionIndex}|${quiz.phase}|${String(quiz.answers.bride)}|${String(quiz.answers.groom)}|${Math.ceil((QUESTION_TIME_MS - quiz.elapsedMs) / 250)}`
        : "";
      if (quizSignature !== lastQuizSignature) {
        lastQuizSignature = quizSignature;
        callbackRefs.current.onQuiz?.(quizViewOf(simulation));
      }
      if (events.heartsRefilled) callbackRefs.current.onHeartsRefilled(events.heartsRefilled);
      if (events.heartCollected || events.flowerCollected || events.dholCollected) callbackRefs.current.onSoundEffect("collect");
      if (events.heartCollected) heartsCollectedRef.current += 1;
      if (events.heartRestored) heartRestoredAt = time;
      if (events.stumbled) callbackRefs.current.onSoundEffect("stumble");
      if (events.blessing) {
        spawnConfetti(particles, 960, 300, reduceEffects ? 30 : 80, palette);
        callbackRefs.current.onSoundEffect("milestone");
      }
      if (events.finale && !finaleSentRef.current) {
        finaleSentRef.current = true;
        finaleStartedAtRef.current = time;
        callbackRefs.current.onSoundEffect("finale");
        callbackRefs.current.onFinale();
      }
      const finaleElapsed = finaleStartedAtRef.current === null ? 0 : time - finaleStartedAtRef.current;
      if (finaleStartedAtRef.current !== null && finaleElapsed >= 11_500 && !finaleBurstDone) {
        finaleBurstDone = true;
        spawnConfetti(particles, RUNNER_LOGICAL_WIDTH / 2, 260, reduceEffects ? 90 : 220, palette, true);
      }
      if (
        simulation.state.status === "complete" &&
        finaleElapsed >= 11_500 &&
        finaleElapsed < FINALE_FOREVER_MS &&
        time - lastFireworkAt > 850
      ) {
        lastFireworkAt = time;
        spawnConfetti(
          particles,
          180 + Math.random() * (RUNNER_LOGICAL_WIDTH - 360),
          80 + Math.random() * 400,
          reduceEffects ? 12 : 34,
          palette,
          true,
        );
      }

      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, RUNNER_LOGICAL_WIDTH, RUNNER_LOGICAL_HEIGHT);
      const introCard = introCards[currentCard.index];
      if (inIntro && introCard) {
        drawIntroScene(context, introCard, currentCard.elapsedMs, time - opening.startedAt, backgroundImage, palette,
          (role, x, y, pose) => drawCharacter(context, role, { ...simulation.state[role], gateStopped: true, animationTimeMs: reducedMotion ? 0 : time }, role === "bride" ? bridePhoto : groomPhoto, palette, x, y, true, pose),
          (x, y) => drawMandap(context, x, y, palette), reducedMotion);
      } else if (simulation.state.status === "complete" && finaleStartedAtRef.current !== null) {
        drawFinale(
          context,
          simulation,
          config,
          palette,
          { backgroundImage, finaleImage, bridePhoto, groomPhoto, milestonePhotos },
          finaleElapsed,
          delta,
          particles,
          reduceEffects,
          heartsCollectedRef.current,
        );
      } else drawFrame(
        context,
        simulation,
        config,
        roomCode,
        palette,
        backgroundImage,
        finaleImage,
        bridePhoto,
        groomPhoto,
        time,
        delta,
        particles,
        reduceEffects,
        countdown,
      );
      // The merged garden dissolves into the split lanes as the countdown begins.
      if (countingDown && countdownElapsed < 400 && !reducedMotion) {
        const lastCard = introCards[introCards.length - 1];
        if (lastCard && introTransitionContext) {
          drawIntroScene(introTransitionContext, lastCard, 1200, INTRO_TOTAL_MS, backgroundImage, palette,
            (role, x, y, pose) => drawCharacter(introTransitionContext, role, { ...simulation.state[role], gateStopped: true, animationTimeMs: time }, role === "bride" ? bridePhoto : groomPhoto, palette, x, y, true, pose),
            (x, y) => drawMandap(introTransitionContext, x, y, palette), reducedMotion);
          context.save();
          context.globalAlpha = 1 - countdownElapsed / 400;
          context.drawImage(introTransition, 0, 0);
          context.restore();
        }
      }
      if (heartRestoredAt !== null && time - heartRestoredAt < 1_100 && simulation.state.status !== "complete") {
        const p = (time - heartRestoredAt) / 1_100;
        context.save();
        context.globalAlpha = 1 - p;
        context.fillStyle = palette.marigold;
        context.shadowColor = palette.gold;
        context.shadowBlur = 12;
        context.font = '800 30px "DM Sans", sans-serif';
        context.textAlign = "center";
        context.fillText("+1 ♥", 1864, 112 - p * 26);
        context.restore();
      }
      if (time - lastStateSentAt >= 200) {
        lastStateSentAt = time;
        const snapshot = simulation.getGameState();
        callbackRefs.current.onState(
          snapshot.status === "complete" ? { ...snapshot, finaleStage: finaleStageAt(finaleElapsed) } : snapshot,
        );
      }
      frameId = requestAnimationFrame(loop);
    };

    frameId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frameId);
      simulationRef.current = null;
      particlesRef.current = [];
    };
  }, [config, roomCode]);

  return (
    <canvas
      ref={canvasRef}
      width={RUNNER_LOGICAL_WIDTH}
      height={RUNNER_LOGICAL_HEIGHT}
      className="runner-canvas block h-full w-full"
      role="img"
      data-opening="true"
      aria-label="Love Story Runner: bride and groom running together through the wedding garden"
    />
  );
});
