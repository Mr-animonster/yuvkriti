import type { GameConfigDraft, PartnerRole } from "@/lib/love-story-types";
import { RunnerSimulation, START_COUNTDOWN_MS } from "@/lib/runner-engine";

export const SHOW_INTRO = true;
export const INTRO_WORD_MS = 90;
export const INTRO_FADE_MS = 200;
export type IntroScene = "mandap-far" | "pandit" | "obstacles" | "couple" | "ready";
export interface IntroCard { hinglish: string; english: string; durationMs: number; scene?: IntroScene }
export const INTRO_CARDS: readonly IntroCard[] = [
  { hinglish: "{weddingDate}. Shubh muhurat, bas kuch minutes door.", english: "The auspicious moment is only minutes away.", scene: "mandap-far", durationMs: 6000 },
  { hinglish: "Mandap saja hai. Pandit ji baar baar ghadi dekh rahe hain.", english: "The mandap is ready, and Pandit ji keeps checking his watch.", scene: "pandit", durationMs: 6500 },
  { hinglish: "Par raaste mein hain: Gussa Fufa, Gossip Aunties, aur ek zabardast DJ!", english: "But the Angry Fufa, the Gossip Aunties and a very loud DJ are in the way.", scene: "obstacles", durationMs: 7000 },
  { hinglish: "Do dil. Ek manzil. Muhurat se pehle pahunchna hai!", english: "Two hearts, one destination, and they must arrive before the muhurat.", scene: "couple", durationMs: 6000 },
  { hinglish: "Kya {groomName} aur {brideName} time par pahunchenge?", english: "Will {groomName} and {brideName} make it on time?", scene: "ready", durationMs: 6000 },
];
export const INTRO_TOTAL_MS = INTRO_CARDS.reduce((total, card) => total + card.durationMs, 0);

export function resolveIntroCards(config: Pick<GameConfigDraft, "brideName" | "groomName" | "weddingDate">): IntroCard[] {
  const [year, month, day] = config.weddingDate.split("-").map(Number);
  const date = new Date(Date.UTC(year ?? 2026, (month ?? 12) - 1, day ?? 2));
  const weddingDate = Number.isNaN(date.getTime()) ? config.weddingDate : new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(date);
  const values: Record<string, string> = { weddingDate, groomName: config.groomName, brideName: config.brideName };
  const fill = (text: string) => text.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);
  return INTRO_CARDS.map((card) => ({ ...card, hinglish: fill(card.hinglish), english: fill(card.english) }));
}

/** Display-owned opening clock: never advances simulation or accepts input before GO. */
export class OpeningSequence {
  private countdownAt: number;
  constructor(public readonly startedAt: number, showIntro = SHOW_INTRO) {
    this.countdownAt = startedAt + (showIntro ? INTRO_TOTAL_MS : 0);
  }
  phase(now: number): "intro" | "countdown" | "running" {
    return now < this.countdownAt ? "intro" : now < this.countdownAt + START_COUNTDOWN_MS ? "countdown" : "running";
  }
  skip(now: number) { if (this.phase(now) === "intro") this.countdownAt = now; }
  countdownElapsed(now: number) { return Math.max(0, now - this.countdownAt); }
  cardAt(now: number) {
    let elapsedMs = Math.max(0, now - this.startedAt);
    for (let index = 0; index < INTRO_CARDS.length; index++) {
      const card = INTRO_CARDS[index];
      if (!card) continue;
      if (elapsedMs < card.durationMs) return { index, elapsedMs };
      elapsedMs -= card.durationMs;
    }
    return { index: INTRO_CARDS.length - 1, elapsedMs: 0 };
  }
  advance(simulation: RunnerSimulation, now: number, deltaMs: number) {
    const phase = this.phase(now);
    if (phase === "intro") simulation.state.status = "intro";
    else if (simulation.state.status === "intro") simulation.state.status = "playing";
    return phase === "running" ? simulation.update(deltaMs) : null;
  }
  jump(simulation: RunnerSimulation, role: PartnerRole, now: number) {
    if (this.phase(now) === "running") simulation.jump(role);
  }
  answer(simulation: RunnerSimulation, role: PartnerRole, questionId: string, optionIndex: number | null, now: number) {
    return this.phase(now) === "running" && simulation.answer(role, questionId, optionIndex);
  }
}