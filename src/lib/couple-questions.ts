/**
 * Couple questions round. Edit the questions below to change the game.
 * - options: 2 to 4 short answers.
 * - correctIndex: position of the right answer (0 = first option), or null for an
 *   opinion question where a "match" means both partners picked the same option.
 * Question 1 is asked at milestone gate 1, question 2 at gate 2, and so on.
 * Extra questions are asked in a Final Round after the last gate.
 */
export interface CoupleQuestion {
  id: string;
  text: string;
  options: string[];
  correctIndex: number | null;
  revealLine: string;
}

export const COUPLE_QUESTIONS: CoupleQuestion[] = [
  // EDIT ME: question 1 (asked at the first milestone gate)
  {
    id: "first-meeting",
    text: "Where did we first meet?",
    options: ["College", "Office", "Through family", "Online"],
    correctIndex: 0,
    revealLine: "Plot twist: it was the chai!",
  },
  // EDIT ME: question 2
  {
    id: "first-gift-yuvraj",
    text: "What was the first gift Yuvraj gave Prakriti?",
    options: ["Flowers", "Chocolates", "A watch", "A handwritten letter"],
    correctIndex: 0,
    revealLine: "Romance level: Bollywood loading…",
  },
  // EDIT ME: question 3
  {
    id: "first-gift-prakriti",
    text: "What was the first gift Prakriti gave Yuvraj?",
    options: ["A shirt", "A book", "A mug", "A photo frame"],
    correctIndex: 0,
    revealLine: "He still says it was the best gift ever!",
  },
  // EDIT ME: question 4
  {
    id: "first-i-love-you",
    text: "Who said 'I love you' first?",
    options: ["Yuvraj", "Prakriti"],
    correctIndex: 0,
    revealLine: "Someone blushed, and everyone saw it!",
  },
  // EDIT ME: question 5 (opinion question: both must pick the same answer)
  {
    id: "late-to-wedding",
    text: "Who is more likely to be late to our own wedding?",
    options: ["Yuvraj", "Prakriti"],
    correctIndex: null,
    revealLine: "The pandit ji is already checking his watch!",
  },
];
