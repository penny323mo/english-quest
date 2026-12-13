/** Stored in the learner's profile: values never change ("jewellery" stays "jewellery"). */
export type Goal = "foundation" | "daily" | "travel" | "restaurant" | "work" | "jewellery";
export type Level = "new" | "some" | "work";

export type SoundResult = "pass" | "miss" | "skip";
export type SoundCheck = { date: string; scores: SoundResult[] };

export type Profile = {
  name: string;
  goal: Goal;
  minutes: 10 | 15 | 20;
  level: Level;
  jyutping: boolean;
  sound?: boolean;
  soundCheck?: SoundCheck;
  retries?: import("./rounds.mjs").RetryQueue;
  missions?: Record<string, import("./rounds.mjs").MissionRecord>;
  starterScores?: Record<string, { listen: [number, number]; read: [number, number] }>;
  xp: number;
  streak: number;
  lastActive: string | null;
};

export type TransferRating = "practice" | "guided" | "independent";
export type LessonDone = { at: string; xp: number; transfer?: TransferRating; transferDays?: Record<string, TransferRating> };

export type StoredCard = {
  id: string;
  due: string;
  stability: number;
  difficulty: number;
  elapsed_days: number;
  scheduled_days: number;
  learning_steps: number;
  reps: number;
  lapses: number;
  state: number;
  last_review?: string;
};

export type LexItem = {
  id: string;
  /** Hidden cards are kept in content but not shown, listed, or scheduled. */
  hidden?: boolean;
  lemma: string;
  pos: string;
  senseId: string;
  ipa: string;
  syllables: string[];
  syllableIpa: string[];
  stress: number;
  audio: string;
  audioSlow: string;
  glossYue: string;
  glossZh: string;
  jyutping: string;
  collocations: string[];
  example: string;
  exampleYue: string;
  say?: string;
  note: string;
  variants: string[];
  sources: string[];
  verified_at: string;
  status: string;
  register?: string;
  usageNotes?: string;
  pitfallsYue?: string;
  related?: string[];
  examples?: { en: string; yue: string; audio: string; audioSlow: string }[];
  miniDialogue?: { en: string; yue: string }[];
};

export type Line = {
  id: string;
  speaker: string;
  speakerLabel: string;
  text: string;
  glossYue: string;
  say?: string;
  hideGloss?: boolean;
  audio: string;
  audioSlow: string;
  /** The recorded clip says a hardcoded learner name. Speak the line instead. */
  runtimeTts?: boolean;
};

export type UnderstandItem = {
  prompt: string;
  choices: string[];
  answer: number;
  explain?: string;
};

export type Chunk = {
  pattern: string;
  example: string;
  glossYue: string;
  answer: string;
  choices: string[];
};

export type BuildChoice = {
  type: "choice";
  promptYue: string;
  choices: string[];
  answer: number;
  explain?: string;
};

export type BuildOrder = {
  type: "order";
  promptYue: string;
  tokens: string[];
  answer: string[];
};

export type QuizItem = {
  type: "listen" | "meaning" | "choice";
  prompt: string;
  lemma?: string;
  choices: string[];
  answer: number;
  explain?: string;
};

export type RoleTurn = {
  partner: string;
  partnerId: string;
  line: string;
  audio: string;
  audioSlow: string;
  expect: string;
  keywords: string[];
  modelAudio: string;
  modelSlow: string;
  runtimeTts?: boolean;
};

export type Lesson = {
  id: string;
  /** Hidden lessons are kept in content but left off the path. */
  hidden?: boolean;
  unit: string;
  titleYue: string;
  titleEn: string;
  canDoYue: string;
  canDoEn: string;
  minutes: number;
  hero: string;
  cast: string[];
  lemmas: string[];
  dialogue: Line[];
  challenge?: Pick<Line, "text" | "glossYue" | "audio" | "audioSlow">;
  understand: UnderstandItem[];
  chunks: Chunk[];
  shadow: { lineId: string; hint: string };
  build: Array<BuildChoice | BuildOrder>;
  roleplay: { you: string; intro: string; turns: RoleTurn[] };
  quiz: QuizItem[];
  sound: {
    ipa: string;
    title: string;
    note: string;
    pairs: { a: string; b: string }[];
    drill: string[];
  };
  next: string | null;
  cefr?: string;
};

export type PathFile = {
  units: {
    id: string;
    title: string;
    blurb: string;
    lessons: { id: string; title?: string; soon?: boolean; cefr?: string }[];
  }[];
};

export type Route =
  | { name: "path" }
  | { name: "trial"; section?: string }
  | { name: "onboarding" }
  | { name: "lesson"; id: string }
  | { name: "review"; round?: string; pair?: string }
  | { name: "words" }
  | { name: "word"; id: string }
  | { name: "profile" }
  | { name: "attributions" }
  | { name: "settings" }
  | { name: "daily" }
  | { name: "vocab"; deckId?: string; quiz?: boolean };

export type DeckFile = {
  decks: { id: string; titleYue: string; level: string; lemmas: string[] }[];
};
