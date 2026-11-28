import { Check, Heart } from "lucide-react";

import type { QuizView } from "@/components/runner-canvas";
import { getPublicMediaUrl } from "@/lib/game-config";
import type { PartnerRole } from "@/lib/love-story-types";
import { QUESTION_TIME_MS } from "@/lib/runner-engine";

interface QuizOverlayProps {
  quiz: QuizView;
  brideName: string;
  groomName: string;
  singleDevice: boolean;
  onAnswer: (role: PartnerRole, optionIndex: number | null) => void;
}

export function QuizOverlay({ quiz, brideName, groomName, singleDevice, onAnswer }: QuizOverlayProps) {
  if (quiz.phase === "photo" && quiz.milestone) {
    const photo = quiz.milestone.photoPath ? getPublicMediaUrl(quiz.milestone.photoPath) : null;
    return (
      <div className="absolute inset-0 z-20 grid place-items-center bg-maroon/55 p-4 sm:p-10" role="dialog" aria-label={`Milestone: ${quiz.milestone.title}`}>
        <article className="grid w-full max-w-4xl overflow-hidden rounded-md border border-wedding-gold bg-card shadow-xl sm:grid-cols-[0.9fr_1.1fr]">
          <div className="aspect-[4/3] bg-secondary sm:aspect-auto">
            {photo && <img src={photo} alt={quiz.milestone.title} className="size-full object-cover" />}
          </div>
          <div className="flex flex-col justify-center p-5 text-left sm:p-9">
            <p className="text-sm font-semibold uppercase text-marigold">A moment in your story</p>
            <h2 className="mt-2 font-display text-4xl font-semibold text-maroon sm:text-6xl">{quiz.milestone.title}</h2>
            <p className="mt-1 text-base font-semibold text-wedding-gold">{quiz.milestone.year}</p>
            <p className="mt-4 text-base leading-7 text-muted-foreground sm:text-xl">{quiz.milestone.caption}</p>
          </div>
        </article>
      </div>
    );
  }

  const asking = quiz.phase === "asking";
  const seconds = Math.ceil(quiz.remainingMs / 1_000);
  const ring = 2 * Math.PI * 26;
  const outcome = quiz.result?.outcome;

  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-[2.5%] bg-maroon/70 p-[3%] text-cream" role="dialog" aria-label="Couple question">
      <div className="flex w-full max-w-5xl items-center justify-between gap-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-marigold sm:text-base">
          {quiz.isFinalRound ? "Final Round" : "Couple question"}
        </p>
        {asking && (
          <div className="relative grid size-14 shrink-0 place-items-center sm:size-20" aria-label={`${seconds} seconds left`}>
            <svg viewBox="0 0 60 60" className="absolute inset-0 size-full -rotate-90">
              <circle cx="30" cy="30" r="26" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="5" />
              <circle
                cx="30" cy="30" r="26" fill="none" stroke="var(--marigold)" strokeWidth="5" strokeLinecap="round"
                strokeDasharray={ring} strokeDashoffset={ring * (1 - quiz.remainingMs / QUESTION_TIME_MS)}
                className="transition-[stroke-dashoffset] duration-300 ease-linear"
              />
            </svg>
            <span className="font-display text-2xl font-semibold sm:text-4xl">{seconds}</span>
          </div>
        )}
      </div>
      <h2 className="max-w-5xl text-center font-display text-3xl font-semibold leading-tight sm:text-6xl">{quiz.text}</h2>

      <div className="grid w-full max-w-5xl grid-cols-2 gap-[3%]">
        {(["bride", "groom"] as const).map((role) => (
          <AnswerCard
            key={`${quiz.questionId}-${role}`}
            quiz={quiz}
            role={role}
            name={role === "bride" ? brideName : groomName}
            showOptions={singleDevice && asking}
            onAnswer={(index) => onAnswer(role, index)}
          />
        ))}
      </div>

      {!asking && outcome && (
        <div className="text-center" role="status">
          {outcome === "both" && (
            <p className="font-display text-3xl font-semibold text-marigold sm:text-5xl">
              Perfect match! +3 <Heart aria-hidden="true" className="inline size-7 fill-current sm:size-10" /> +300
            </p>
          )}
          {outcome === "one" && (
            <p className="font-display text-3xl font-semibold text-marigold sm:text-5xl">
              One of you knew! +1 <Heart aria-hidden="true" className="inline size-7 fill-current sm:size-10" /> +100
            </p>
          )}
          {outcome === "none" && (
            <div className="inline-block animate-[quiz-wobble_0.5s_ease-in-out_3]">
              <p className="font-display text-4xl font-semibold text-marigold sm:text-6xl">Oops!</p>
              <p className="mt-1 text-base font-semibold sm:text-2xl">{quiz.revealLine}</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function AnswerCard({ quiz, role, name, showOptions, onAnswer }: {
  quiz: QuizView;
  role: PartnerRole;
  name: string;
  showOptions: boolean;
  onAnswer: (optionIndex: number | null) => void;
}) {
  const answer = quiz.answers[role];
  const revealed = quiz.phase !== "asking";
  const picked = typeof answer === "number" ? quiz.options[answer] : null;
  const isCorrect = typeof answer === "number" && quiz.correctIndex === answer;
  const tone = role === "bride" ? "border-bride-red" : "border-wedding-gold";

  return (
    <div className={`flex min-h-[8rem] flex-col rounded-md border-4 ${tone} bg-card p-3 text-maroon shadow-lg sm:min-h-[11rem] sm:p-5`}>
      <p className="font-display text-2xl font-semibold sm:text-4xl">{name}</p>
      {showOptions && answer === null ? (
        <div className="mt-2 grid flex-1 gap-2">
          {quiz.options.map((option, index) => (
            <button
              key={option}
              type="button"
              onPointerDown={(event) => { event.preventDefault(); onAnswer(index); }}
              className="min-h-11 touch-manipulation rounded-md bg-maroon px-3 text-lg font-bold text-cream sm:text-2xl"
            >
              {option}
            </button>
          ))}
          <button type="button" onPointerDown={() => onAnswer(null)} className="text-sm font-semibold text-muted-foreground underline">
            Pass
          </button>
        </div>
      ) : revealed ? (
        <div className="mt-2 flex flex-1 animate-[quiz-flip_0.5s_ease-out] flex-col justify-center" key="revealed">
          <p className={`rounded-md px-3 py-2 text-xl font-bold sm:text-3xl ${isCorrect ? "bg-emerald-600 text-white" : "bg-secondary"}`}>
            {picked ?? "Passed"}
          </p>
          {quiz.correctIndex !== null && !isCorrect && (
            <p className="mt-2 text-sm font-semibold text-emerald-700 sm:text-lg">Answer: {quiz.options[quiz.correctIndex]}</p>
          )}
        </div>
      ) : answer !== null ? (
        <p className="mt-2 flex flex-1 items-center gap-2 text-xl font-semibold sm:text-3xl">
          <Check aria-hidden="true" className="size-8 animate-[quiz-tick_0.4s_ease-out] text-emerald-600" /> Locked in
        </p>
      ) : (
        <p className="mt-2 flex flex-1 items-center text-xl font-medium text-muted-foreground sm:text-3xl">Thinking…</p>
      )}
    </div>
  );
}
