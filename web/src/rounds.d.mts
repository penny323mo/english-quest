import type { QuizItem } from "./types";
export type RetryQueue = Record<string, { due: string; step: 0 | 1 }>;
export type MissionRecord = { date: string; outcome: "help" | "guided" | "solo"; solo?: string; retained?: string };
export function retryKey(lessonId: string, index: number, item: QuizItem): string;
export function nextRetries(queue: RetryQueue, key: string, correct: boolean, today: string): RetryQueue;
export function weekStart(day: string): string;
export function variantFor(date: string): number;
export function nextMission(previous: MissionRecord | undefined, today: string, event: "help" | "finish"): MissionRecord;
