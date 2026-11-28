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
    options: ["Pune", "Bangalore", "Patna", "Mumbai"],
    correctIndex: 3,
    revealLine: "Mumbai it was! The city of dreams did its job.",
  },
  // EDIT ME: question 2
  {
    id: "first-gift-yuvraj",
    text: "What was the first gift Yuvraj gave Prakriti?",
    options: ["Flowers", "Chocolates", "A Phone", "A handwritten letter"],
    correctIndex: 2,
    revealLine: "A phone! Romance with a data plan.",
  },
  // EDIT ME: question 3
  {
    id: "first-gift-prakriti",
    text: "What was the first gift Prakriti gave Yuvraj?",
    options: ["A shirt", "A trolley", "A mug", "A photo frame"],
    correctIndex: 1,
    revealLine: "A trolley! Clearly she was already planning the honeymoon.",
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
