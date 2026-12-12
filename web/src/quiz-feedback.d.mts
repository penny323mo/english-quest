import type { LexItem, QuizItem } from "./types";
export function quizFeedback(item: QuizItem, lemmas: string[], byId: Record<string, LexItem>): string | undefined;
export function contrastWord(choice: string, lesson: import("./types").Lesson, lex: LexItem[], clips: Record<string, { audio: string }>): string | undefined;
