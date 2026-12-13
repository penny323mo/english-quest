import lexFile from "../../content/lexicon.json";
import pathFile from "../../content/path.json";
import f1 from "../../content/lessons/f1.json";
import f2 from "../../content/lessons/f2.json";
import f3 from "../../content/lessons/f3.json";
import f4 from "../../content/lessons/f4.json";
import f5 from "../../content/lessons/f5.json";
import f6 from "../../content/lessons/f6.json";
import j1 from "../../content/lessons/j1.json";
import j2 from "../../content/lessons/j2.json";
import j3 from "../../content/lessons/j3.json";
import j4 from "../../content/lessons/j4.json";
import j5 from "../../content/lessons/j5.json";
import j6 from "../../content/lessons/j6.json";
import j7 from "../../content/lessons/j7.json";
import t1 from "../../content/lessons/t1.json";
import r10 from "../../content/lessons/r10.json";
import t2 from "../../content/lessons/t2.json";
import t11 from "../../content/lessons/t11.json";
import t3 from "../../content/lessons/t3.json";
import r1 from "../../content/lessons/r1.json";
import r2 from "../../content/lessons/r2.json";
import r3 from "../../content/lessons/r3.json";
import t4 from "../../content/lessons/t4.json";
import t5 from "../../content/lessons/t5.json";
import r4 from "../../content/lessons/r4.json";
import d6 from "../../content/lessons/d6.json";
import r9 from "../../content/lessons/r9.json";
import r5 from "../../content/lessons/r5.json";
import w1 from "../../content/lessons/w1.json";
import j8 from "../../content/lessons/j8.json";
import j9 from "../../content/lessons/j9.json";
import j10 from "../../content/lessons/j10.json";
import t6 from "../../content/lessons/t6.json";
import d1 from "../../content/lessons/d1.json";
import d2 from "../../content/lessons/d2.json";
import t7 from "../../content/lessons/t7.json";
import w2 from "../../content/lessons/w2.json";
import w3 from "../../content/lessons/w3.json";
import w8 from "../../content/lessons/w8.json";
import d3 from "../../content/lessons/d3.json";
import d8 from "../../content/lessons/d8.json";
import t10 from "../../content/lessons/t10.json";
import d4 from "../../content/lessons/d4.json";
import d5 from "../../content/lessons/d5.json";
import d7 from "../../content/lessons/d7.json";
import j12 from "../../content/lessons/j12.json";
import t8 from "../../content/lessons/t8.json";
import j11 from "../../content/lessons/j11.json";
import w4 from "../../content/lessons/w4.json";
import r8 from "../../content/lessons/r8.json";
import w7 from "../../content/lessons/w7.json";
import r6 from "../../content/lessons/r6.json";
import w5 from "../../content/lessons/w5.json";
import j14 from "../../content/lessons/j14.json";
import r7 from "../../content/lessons/r7.json";
import w6 from "../../content/lessons/w6.json";
import t9 from "../../content/lessons/t9.json";
import j13 from "../../content/lessons/j13.json";
import j15 from "../../content/lessons/j15.json";
import t12 from "../../content/lessons/t12.json";
import d9 from "../../content/lessons/d9.json";
import r11 from "../../content/lessons/r11.json";
import w9 from "../../content/lessons/w9.json";
import j16 from "../../content/lessons/j16.json";
import t13 from "../../content/lessons/t13.json";
import d10 from "../../content/lessons/d10.json";
import j17 from "../../content/lessons/j17.json";
import r12 from "../../content/lessons/r12.json";
import w10 from "../../content/lessons/w10.json";
import t14 from "../../content/lessons/t14.json";
import r13 from "../../content/lessons/r13.json";
import j18 from "../../content/lessons/j18.json";
import d11 from "../../content/lessons/d11.json";
import d12 from "../../content/lessons/d12.json";
import t15 from "../../content/lessons/t15.json";
import w11 from "../../content/lessons/w11.json";
import r14 from "../../content/lessons/r14.json";
import j19 from "../../content/lessons/j19.json";
import t16 from "../../content/lessons/t16.json";
import t17 from "../../content/lessons/t17.json";
import j20 from "../../content/lessons/j20.json";
import d13 from "../../content/lessons/d13.json";
import r15 from "../../content/lessons/r15.json";
import w12 from "../../content/lessons/w12.json";
import w13 from "../../content/lessons/w13.json";
import t18 from "../../content/lessons/t18.json";
import t19 from "../../content/lessons/t19.json";
import j21 from "../../content/lessons/j21.json";
import j22 from "../../content/lessons/j22.json";
import d14 from "../../content/lessons/d14.json";
import r16 from "../../content/lessons/r16.json";
import t20 from "../../content/lessons/t20.json";
import j23 from "../../content/lessons/j23.json";
import r17 from "../../content/lessons/r17.json";
import w14 from "../../content/lessons/w14.json";
import w15 from "../../content/lessons/w15.json";
import j24 from "../../content/lessons/j24.json";
import t21 from "../../content/lessons/t21.json";
import decksFile from "../../content/decks.json";
import type { DeckFile, Goal, Lesson, LexItem, PathFile } from "./types";
import { beginnerLesson, lessonOpen, nextInGoalTrack, todayLesson } from "./unlock.mjs";

const lexAll = lexFile as unknown as { items: LexItem[]; license: string; accent: string };
/** Cards marked hidden stay in content (and in the learner's saved reviews) but are not shown or scheduled. */
export const lexicon = { ...lexAll, items: lexAll.items.filter((item) => !item.hidden) };
export const pathData = pathFile as unknown as PathFile;
export const lessons = [f1, f2, f3, f4, f5, j1, r1, f6, j2, t1, r10, d4, d5, d7, j3, t2, t17, t11, r2, j4, j5, t3, r3, t4, r4, d6, r9, r13, j6, j7, j15, j18, j20, t5, t12, t15, t13, r12, r14, r15, r16, r5, r11, w1, d1, d12, d2, d14, t7, w4, r8, d10, w7, j8, d9, d11, d13, j9, j10, j19, j16, j22, j21, j17, t6, t19, r6, j12, r7, t8, t16, t18, w2, w3, w9, w8, w11, w12, w13, d3, d8, t10, t14, w5, w10, j14, t21, j11, w6, t9, j13, t20, j23, r17, w14, w15, j24].filter((lesson) => !(lesson as { hidden?: boolean }).hidden) as unknown as Lesson[];


export const SHIPPED = ["F1", "F2", "F3", "F4", "F5", "J1", "R1", "F6", "J2", "T1", "R10", "D4", "D5", "D7", "J3", "T2", "T17", "T11", "R2", "J4", "J5", "T3", "R3", "T4", "R4", "D6", "R9", "R13", "J6", "J7", "J15", "J18", "J20", "T5", "T12", "T15", "T13", "R12", "R14", "R15", "R16", "R5", "R11", "W1", "D1", "D12", "D2", "D14", "T7", "W4", "R8", "D10", "W7", "J8", "D9", "D11", "D13", "J9", "J10", "J19", "J16", "J22", "J21", "J17", "T6", "T19", "R6", "J12", "R7", "T8", "T16", "T18", "W2", "W3", "W9", "W8", "W11", "W12", "W13", "D3", "D8", "T10", "T14", "W5", "W10", "J14", "T21", "J11", "W6", "T9", "J13"] as const;

export const lessonById: Record<string, Lesson> = Object.fromEntries(lessons.map((l) => [l.id, l]));
export const lexById: Record<string, LexItem> = Object.fromEntries(lexicon.items.map((i) => [i.id, i]));

function reviewDeck(id: string, titleYue: string, source: Lesson[]) {
  return { id, titleYue, level: "", lemmas: [...new Set(source.flatMap(lesson => lesson.lemmas))].filter(word => Object.hasOwn(lexById, word)) };
}

export const decks: DeckFile = {
  decks: [reviewDeck("foundation", "打好基礎", lessons.filter(lesson => lesson.id.startsWith("F"))), ...decksFile.decks],
};

export function deckById(id: string) {
  if (id.startsWith("lesson-")) {
    const lesson = lessons.find(row => "lesson-" + row.id === id);
    return lesson && reviewDeck(id, lesson.titleYue, [lesson]);
  }
  return decks.decks.find(deck => deck.id === id);
}

export { GOAL_LABEL } from "./goals";

export const CAST_LABEL: Record<string, string> = {
  mei: "Mei",
  tom: "Tom",
  ana: "Ana",
  kai: "Kai",
  ling: "你",
  jo: "Jo",
  sam: "Sam",
  kim: "Kim",
  ray: "Ray",
  noa: "Noa",
  may: "May",
  pat: "Pat",
  nia: "Nia",
  ada: "Ada",
  owen: "Owen",
  wen: "Wen",
  ben: "Ben",
  lea: "Lea",
  ren: "Ren",
  mina: "Mina",
  cole: "Cole",
  suki: "Suki",
  ruth: "Ruth",
  hugh: "Hugh",
  zuri: "Zuri",
  lina: "Lina",
  pesi: "Pesi",
  nori: "Nori",
  eddy: "Eddy",
  reid: "Reid",
  ines: "Ines",
  opal: "Opal",
  hugo: "Hugo",
  wynn: "Wynn",
  beau: "Beau",
  nina: "Nina",
  sora: "Sora",
  ida: "Ida",
  gus: "Gus",
  mira: "Mira",
  cleo: "Cleo",
  otto: "Otto",
  hana: "Hana",
  glen: "Glen",
  nell: "Nell",
};

export function asset(path: string): string {
  const base = import.meta.env.BASE_URL || "/";
  return base + path.replace(/^\//, "");
}

/** startedId: the lesson the learner is part-way through (lessonCursor), which stays open. */
export function isLessonOpen(id: string, goal: Goal, progress: Record<string, unknown>, startedId?: string | null): boolean {
  if (!lessonById[id]) return false;
  const order = SHIPPED as readonly string[];
  return lessonOpen(id, goal, progress, order, startedId);
}

/** 今日: first open, unfinished lesson in the goal's track; the shipped order once that track is done or for foundation. */
export function todayLessonId(goal: Goal, progress: Record<string, unknown>, startedId?: string | null): string | null {
  return todayLesson(goal, progress, SHIPPED, startedId);
}

/** The goal track's next unfinished lesson, or null for foundation or a finished track. */
export function goalNextId(goal: Goal, progress: Record<string, unknown>, startedId?: string | null): string | null {
  return nextInGoalTrack(goal, progress, SHIPPED, startedId);
}

/** Match 今日 after completion, even when the learner finished a track out of path order. */
export function nextLessonAfter(lesson: Lesson, goal: Goal | undefined, progress: Record<string, unknown>, level?: string, scores?: readonly string[]): Lesson | undefined {
  const recommended = beginnerLesson(level, progress, scores) ?? (goal ? todayLessonId(goal, progress) : null);
  if (recommended && recommended !== lesson.id) return lessonById[recommended];
  // While the lesson is still in progress, prefetch the next illustration.
  return !progress[lesson.id] && lesson.next ? lessonById[lesson.next] : undefined;
}

// A can-do statement describes a target, even when a learner skips the quiz.
export function practicePrompt(goal: string) {
  return goal.replace(/^你識/, "試吓").replace(/仲識|亦識/g, "再");
}

export function go(hash: string) {
  const next = hash.startsWith("#") ? hash : `#${hash}`;
  if (location.hash !== next) location.hash = next;
  else window.dispatchEvent(new HashChangeEvent("hashchange"));
}
