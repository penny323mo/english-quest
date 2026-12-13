import { WordButton } from "./WordSheet";
import { keywordHits, shadowKeywords } from "./speech-match.mjs";
import { retryKey } from "./rounds.mjs";
import { useListening } from "./listening";
import { wordAudio, wordPronunciation } from "./word-audio";
import { Milestone } from "./Milestones";
import { StarterListening, TransferPractice } from "./learning-steps";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Mouth, mouthsFor } from "./components/Mouth";
import { ArtImg, preloadArt, whenArtDecoded } from "./art";
import { CAST_LABEL, SHIPPED, asset, isLessonOpen, practicePrompt, lessonById, lexById, lexicon, nextLessonAfter } from "./data";
import heroStyle from "../../content/art-style-heroes.json";
import heroLqip from "../../content/hero-lqip.json";
import {
  absAsset,
  audioSnapshot,
  getRecognizer,
  playAsset,
  playUrl,
  recorderMime,
  stopAudio,
  subscribeAudio,
} from "./media";
import { contrastWord, quizFeedback } from "./quiz-feedback.mjs";
import { quizRecapLine } from "./persist.mjs";
import { karaokeSpans, stressSplit } from "./stress.mjs";
import { createMic } from "./recorder.mjs";
import { playSfx } from "./sfx";
import { fillLearner } from "./learner";
import { useStore } from "./store";
import type { BuildOrder, Lesson, LexItem, QuizItem } from "./types";
import { BEAT_LABELS } from "./beats";
import { clampResumePoint, itemCounts, quizResumePoint } from "./resume.mjs";
import { seededOrder } from "./choice-order.js";
import { orderTokenIndices } from "./order-bank.js";

const BEATS = BEAT_LABELS;

function shadowTip(lesson: Lesson): string {
  switch (lesson.id) {
    case "F1": return "ship 嘅舌位稍低，sheep 嘅舌位較高。試吓交替讀呢兩個詞。";
    case "F2": return "morning 重讀第一節，尾音 /ŋ/ 唔使加一個 g 音。";
    case "F3": return "問價錢時，留意 how much。much 尾音係 /tʃ/。";
    case "J1": return "store 開頭嘅 /s/ 同 /t/ 連住讀，中間唔加元音。";
    case "J2": return "watch 開頭圓唇，結尾係 /tʃ/。試吓聽清楚 ring 同 watch。";
    default: return lesson.sound.note;
  }
}

function roleTip(youId: string): string {
  const name = CAST_LABEL[youId];
  if (youId !== "ling" && name && name !== "你") {
    return `你扮 ${name}。等對方講完先答，中途唔會插嘴。`;
  }
  return "輪到你講。等對方講完先答，中途唔會插嘴。";
}

export function LessonView({ id }: { id: string }) {
  const lesson = lessonById[id];
  const profile = useStore((s) => s.profile);
  const progress = useStore((s) => s.progress);
  const started = useStore((s) => s.lessonCursor?.lessonId ?? null);
  if (!lesson || !profile) {
    return (
      <section className="screen plain">
        <a className="back" href="#/">返路徑</a>
        <h1>搵唔到呢課</h1>
        <p className="lede">路徑上面冇呢課，唔會有連結。</p>
      </section>
    );
  }
  if (!isLessonOpen(lesson.id, profile.goal, progress, started)) {
    return (
      <section className="screen plain">
        <a className="back" href="#/">返路徑</a>
        <h1>{lesson.titleYue}</h1>
        <p className="lede">先完成上一課，呢度就會開。如果你揀咗相關目標，該組第一課會提早開。</p>
        <a className="btn" href="#/">返路徑</a>
      </section>
    );
  }
  return <Player key={lesson.id} lesson={lesson} />;
}

function Player({ lesson }: { lesson: Lesson }) {
  const cursor = useStore((s) => s.lessonCursor);
  const setLessonCursor = useStore((s) => s.setLessonCursor);
  const [start] = useState(() => {
    const state = useStore.getState();
    const savedCursor = state.lessonCursor;
    const match = Boolean(savedCursor && savedCursor.lessonId === lesson.id && !state.progress[lesson.id]);
    if (match && savedCursor?.atHook) {
      if (state.resumeArmed) queueMicrotask(() => useStore.setState({ resumeArmed: false }));
      return { gate: "play" as const, beat: 0, sub: 0, quizScore: 0, quizAnswered: 0 };
    }
    if (state.resumeArmed && match && savedCursor) {
      queueMicrotask(() => useStore.setState({ resumeArmed: false }));
      const point = clampResumePoint(savedCursor.beat, savedCursor.sub, itemCounts(lesson));
      if (point.restart) return { gate: "play" as const, beat: 0, sub: 0, quizScore: 0, quizAnswered: 0 };
      return {
        gate: "play" as const,
        beat: point.beat,
        sub: point.sub,
        quizScore: savedCursor.quizScore,
        quizAnswered: savedCursor.quizAnswered,
      };
    }
    if (state.resumeArmed) queueMicrotask(() => useStore.setState({ resumeArmed: false }));
    if (match) return { gate: "ask" as const, beat: 0, sub: 0, quizScore: 0, quizAnswered: 0 };
    return { gate: "play" as const, beat: 0, sub: 0, quizScore: 0, quizAnswered: 0 };
  });
  const [gate, setGate] = useState<"ask" | "play">(start.gate);
  const [beat, setBeat] = useState(start.beat);
  const [sub, setSub] = useState(start.sub);
  const [quizScore, setQuizScore] = useState(start.quizScore);
  const [quizAnswered, setQuizAnswered] = useState(start.quizAnswered);
  // The quiz question (by index) the learner has answered but not yet left.
  const [answeredAt, setAnsweredAt] = useState<number | null>(null);
  const enqueue = useStore((s) => s.enqueueLemmas);
  const complete = useStore((s) => s.completeLesson);
  const heroProfile = useStore((s) => s.profile);
  const heroProgress = useStore((s) => s.progress);
  const [repeat] = useState(() => !!heroProgress[lesson.id]);
  const saved = useRef(false);
  const sheetRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    stopAudio();
    sheetRef.current?.scrollTo(0, 0);
  }, [beat, sub]);

  // Keep the scroll container and its focus context across lesson steps.
  useEffect(() => {
    if (!beat || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const entry = sheetRef.current?.animate?.([
      { opacity: .65, transform: "translateY(9px)" }, { opacity: 1, transform: "none" },
    ], { duration: 200, easing: "ease-out" });
    return () => entry?.cancel();
  }, [beat]);

  useEffect(() => {
    if (gate !== "play") return;
    if (beat < 1 || beat > 9) return;
    const point = quizResumePoint(beat, sub, answeredAt === sub, lesson.quiz.length);
    setLessonCursor({
      lessonId: lesson.id,
      beat: point.beat,
      sub: point.sub,
      quizScore,
      quizAnswered,
    });
  }, [answeredAt, beat, gate, lesson.id, lesson.quiz.length, quizAnswered, quizScore, setLessonCursor, sub]);

  useEffect(() => {
    if (gate !== "play" || beat !== 10 || saved.current) return;
    saved.current = true;
    enqueue(lesson.lemmas);
    complete(lesson.id, 15 + quizScore * 3);
  }, [beat, complete, enqueue, gate, lesson, quizScore]);

  const advance = () => {
    stopAudio();
    setSub(0);
    setBeat((b) => Math.min(BEATS.length - 1, b + 1));
  };

  const shownBeat = gate === "ask" && cursor?.lessonId === lesson.id ? cursor.beat : beat;

  function resume() {
    if (!cursor || cursor.lessonId !== lesson.id) return;
    const point = clampResumePoint(cursor.beat, cursor.sub, itemCounts(lesson));
    if (point.restart) {
      restart();
      return;
    }
    setBeat(point.beat);
    setSub(point.sub);
    setQuizScore(cursor.quizScore);
    setQuizAnswered(cursor.quizAnswered);
    setAnsweredAt(null);
    setGate("play");
  }

  function restart() {
    useStore.getState().restartLesson(lesson.id);
    setBeat(0);
    setSub(0);
    setQuizScore(0);
    setQuizAnswered(0);
    setAnsweredAt(null);
    setGate("play");
  }

  const nxtForHero = nextLessonAfter(lesson, heroProfile?.goal, heroProgress, heroProfile?.level, heroProfile?.soundCheck?.scores);
  const heroPath = beat === 11 ? (nxtForHero?.hero || "") : lesson.hero;
  const heroKey = (heroPath.split("/").pop() || "").replace(".webp", "");
  const heroFocus = (heroStyle.focus as Record<string, string>)[heroKey] || "center 30%";
  const lqip = (heroLqip as Record<string, string>)[heroKey] || "";
  preloadArt([
    asset(lesson.hero),
    ...lesson.cast.map((id) => asset(`assets/art/refs/${id}.webp`)),
    ...(nxtForHero?.hero ? [asset(nxtForHero.hero)] : []),
  ]);

  return (
    <div className="lesson">
      <link rel="preload" as="image" href={asset(lesson.hero)} />
      {lesson.cast.map((id) => (
        <link key={id} rel="preload" as="image" href={asset(`assets/art/refs/${id}.webp`)} />
      ))}
      <div
        className={heroPath ? "hero" : "hero plain"}
        data-beat={beat}
        style={{
          "--hero-focus": heroFocus,
          "--hero-lqip": lqip ? `url("${lqip}")` : "none",
        } as CSSProperties}
      >
        {heroPath ? <ArtImg src={asset(heroPath)} alt="" width={900} height={1200} fill /> : null}
      </div>
      <div className="lesson-top">
        <a href="#/">關閉</a>
        <div className="beats" aria-label={`進度 ${shownBeat + 1} / ${BEATS.length}`}>
          {BEATS.map((label, i) => (
            <span key={label} className={i <= shownBeat ? "on" : ""} />
          ))}
        </div>
        <span className="beat-name">{BEATS[shownBeat]}</span>
      </div>
      <div className="sheet" data-beat={beat} ref={sheetRef}>
        {gate === "ask" && cursor?.lessonId === lesson.id ? (
          <>
            <p className="who">未完成</p>
            <h2>繼續呢課？</h2>
            <p className="lede">你上次停喺{BEATS[cursor.beat]}。</p>
            <button className="btn block" type="button" onClick={resume}>繼續</button>
            <button className="btn ghost block" type="button" onClick={restart}>重新開始</button>
          </>
        ) : null}
        {gate === "play" && beat === 0 && <Hook lesson={lesson} onNext={advance} />}
        {gate === "play" && beat === 1 && <Goal lesson={lesson} onNext={advance} />}
        {gate === "play" && beat === 2 && <Hear lesson={lesson} onNext={advance} />}
        {gate === "play" && beat === 3 && lesson.understand[sub] && (
          <Choices
            key={`u-${sub}`}
            prompt={lesson.understand[sub].prompt}
            choices={lesson.understand[sub].choices}
            answer={lesson.understand[sub].answer}
            explain={lesson.understand[sub].explain}
            onNext={() => (sub + 1 < lesson.understand.length ? setSub(sub + 1) : advance())}
          />
        )}
        {gate === "play" && beat === 4 && lesson.chunks[sub] && (
          <ChunkStep
            key={`c-${sub}`}
            pattern={lesson.chunks[sub].pattern}
            gloss={lesson.chunks[sub].glossYue}
            choices={lesson.chunks[sub].choices}
            answer={lesson.chunks[sub].answer}
            onNext={() => (sub + 1 < lesson.chunks.length ? setSub(sub + 1) : advance())}
          />
        )}
        {gate === "play" && beat === 5 && <Shadow lesson={lesson} onNext={advance} />}
        {gate === "play" && beat === 6 && <BuildStep lesson={lesson} sub={sub} setSub={setSub} onDone={advance} />}
        {gate === "play" && beat === 7 && <RoleBeat lesson={lesson} sub={sub} setSub={setSub} onDone={advance} />}
        {gate === "play" && beat === 8 && lesson.quiz[sub] && (
          <QuizStep
            key={sub}
            item={lesson.quiz[sub]}
            lesson={lesson}
            onResult={(correct) => {
              useStore.getState().recordQuiz(retryKey(lesson.id, sub, lesson.quiz[sub]), correct);
              if (correct) setQuizScore(n => n + 1);
              setQuizAnswered((n) => n + 1);
              setAnsweredAt(sub);
            }}
            onSkip={() => (sub + 1 < lesson.quiz.length ? setSub(sub + 1) : advance())}
            onNext={() => (sub + 1 < lesson.quiz.length ? setSub(sub + 1) : advance())}
          />
        )}
        {gate === "play" && beat === 9 && <Sound lesson={lesson} onNext={advance} />}
        {gate === "play" && beat === 10 && <Recap lesson={lesson} score={quizScore} answered={quizAnswered} repeat={repeat} onNext={advance} />}
        {gate === "play" && beat === 11 && <NextBeat lesson={lesson} />}
      </div>
    </div>
  );
}

function Hook({ lesson, onNext }: { lesson: Lesson; onNext: () => void }) {
  const [decoded, setDecoded] = useState(false);
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    let live = true;
    const hero = asset(lesson.hero);
    const chips = lesson.cast.map((id) => asset(`assets/art/refs/${id}.webp`));
    const timer = window.setTimeout(() => {
      if (live) setWaited(true);
    }, 1200);
    Promise.all([
      whenArtDecoded([hero], 900),
      whenArtDecoded(chips, 1),
    ]).then(() => {
      if (live) setDecoded(true);
    });
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [lesson]);
  const ready = waited && decoded;
  return (
    <>
      <p className="who">{lesson.minutes} 分鐘 · {BEATS[0]}</p>
      <h2>{lesson.titleYue}</h2>
      <p className="kicker" lang="en">{lesson.titleEn}</p>
      <div className="cast">
        {lesson.cast.map((id) => (
          <ArtImg key={id} src={asset(`assets/art/refs/${id}.webp`)} alt={CAST_LABEL[id] || id} width={44} height={44} />
        ))}
      </div>
      <button className="btn block" type="button" onClick={onNext} disabled={!ready}>入去場景</button>
    </>
  );
}

function Goal({ lesson, onNext }: { lesson: Lesson; onNext: () => void }) {
  return (
    <>
      <p className="who">呢課之後你可以</p>
      <h2>{lesson.canDoYue}</h2>
      <p className="lede" lang="en">{lesson.canDoEn}</p>
      <StarterListening key={lesson.id} id={lesson.id} />
      <button className="btn block" type="button" onClick={onNext}>去聽</button>
    </>
  );
}

function GlossLine({ text, hidden }: { text: string; hidden?: boolean }) {
  const [open, setOpen] = useState(false);
  if (!text.trim()) return null;
  if (hidden && !open) {
    return (
      <button className="btn quiet gloss-reveal" type="button" onClick={() => setOpen(true)}>
        顯示中文
      </button>
    );
  }
  return <span className="gloss">{text}</span>;
}

function Hear({ lesson, onNext }: { lesson: Lesson; onNext: () => void }) {
  const learner = useStore((s) => s.profile?.name);
  const [slow, setSlow] = useState(false);
  const [, setTick] = useState(0);
  useEffect(() => subscribeAudio(() => setTick((n) => n + 1)), []);
  const snap = audioSnapshot();
  return (
    <>
      <p className="who">聽完先。撳一句先會出聲。</p>
      <label className="toggle">
        <span>慢速</span>
        <input type="checkbox" checked={slow} onChange={(e) => setSlow(e.target.checked)} />
      </label>
      {lesson.dialogue.map((line) => {
        const path = slow ? line.audioSlow : line.audio;
        const playing = snap.src === absAsset(path) && !snap.paused;
        const parts = fillLearner(line.text, learner).split(/(\s+)/);
        const total = parts.filter((w) => w.trim()).length || 1;
        const idx = playing && snap.duration
          ? Math.min(total - 1, Math.floor((snap.time / snap.duration) * total))
          : -1;
        let seen = 0;
        return (
          <div key={line.id} className="choice hear-line">
            <button className="hear-play" type="button" onClick={() => playAsset(path)}>
              <span className="who">{fillLearner(line.speakerLabel, learner)}</span>
              <span className="line" lang="en">
                {parts.map((part, i) => {
                  if (!part.trim()) return <span key={`${line.id}-${i}`}>{part}</span>;
                  const mine = seen;
                  seen += 1;
                  return (
                    <span key={`${line.id}-${i}`} className={mine === idx ? "kword on" : "kword"}>
                      {part}
                    </span>
                  );
                })}
              </span>
            </button>
            <GlossLine text={fillLearner(line.glossYue, learner)} hidden={line.hideGloss} />
          </div>
        );
      })}
      <button className="btn block" type="button" onClick={onNext}>聽完，繼續</button>
    </>
  );
}

function Choices({
  blocked = false,
  contrast,
  prompt,
  choices,
  answer,
  explain,
  onResult,
  onNext,
  onSkip,
}: {
  blocked?: boolean;
  contrast?: (choice: string) => string[] | undefined;
  prompt: string;
  choices: string[];
  answer: number;
  explain?: string;
  onResult?: (ok: boolean) => void;
  onNext: () => void;
  onSkip?: () => void;
}) {
  const learner = useStore((s) => s.profile?.name);
  const [picked, setPicked] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const [seed] = useState(() => (Math.floor(Math.random() * 0x7fffffff) ^ (choices.length * 997) ^ prompt.length) >>> 0);
  const order = seededOrder(choices.length, seed);
  const shownAnswer = order.indexOf(answer);
  const comparison = picked !== null && picked !== shownAnswer ? contrast?.(choices[order[picked]]) : undefined;
  const mark = prompt.includes("即係問緊咩？") ? "即係問緊咩？" : prompt.includes("呢句即係點？") ? "呢句即係點？" : "";
  const english = mark ? prompt.replace(mark, "").trim() : "";
  return (
    <>
      {mark ? (
        <div className="stem">
          <p className="stem-yue">{mark}</p>
          <h2 lang="en">{fillLearner(english, learner)}</h2>
        </div>
      ) : (
        <h2>{fillLearner(prompt, learner)}</h2>
      )}
      <div className="stack">
        {order.map((src, i) => {
          const choice = choices[src];
          let cls = "choice";
          if (done && i === shownAnswer) cls += " good";
          else if (done && picked === i && i !== shownAnswer) cls += " miss";
          else if (picked === i) cls += " picked";
          return (
            <button
              key={`${choice}-${i}`}
              className={cls}
              type="button"
              disabled={blocked && !done}
              onClick={() => {
                if (done || blocked) return;
                setPicked(i);
                setDone(true);
                onResult?.(i === shownAnswer);
                playSfx(i === shownAnswer ? "correct" : "wrong");
              }}
            >
              <span className="choice-letter">{String.fromCharCode(65 + i)}</span>
              <span>{fillLearner(choice, learner)}</span>
            </button>
          );
        })}
      </div>
      {!done ? (
        <button className="btn ghost block" type="button" onClick={onSkip || onNext}>跳過呢題</button>
      ) : (
        <div className={`result-sheet ${picked === shownAnswer ? "good" : "miss"}`} role="status">
          <strong>{picked === shownAnswer ? "啱晒" : "差少少"}</strong>
          {picked !== null && picked !== shownAnswer && (
            <p>你揀咗「{fillLearner(choices[order[picked]], learner)}」，正確係「{fillLearner(choices[answer], learner)}」。</p>
          )}
          {explain && <p>{fillLearner(explain, learner)}</p>}
          {comparison && (
            <div className="row-btns" role="group" aria-label="對照兩個音">
              {comparison.map(id => (
                <button type="button" key={id} className="btn quiet" onClick={() => playAsset(wordAudio[id].audio)}>
                  聽 {lexById[id].lemma} · {lexById[id].glossYue}
                </button>
              ))}
            </div>
          )}
          <button className="btn block" type="button" onClick={onNext}>繼續</button>
        </div>
      )}
    </>
  );
}

function ChunkStep({
  pattern,
  gloss,
  choices,
  answer,
  onNext,
}: {
  pattern: string;
  gloss: string;
  choices: string[];
  answer: string;
  onNext: () => void;
}) {
  const answerIndex = Math.max(0, choices.indexOf(answer));
  return (
    <Choices
      prompt={pattern}
      choices={choices}
      answer={answerIndex}
      explain={gloss}
      onNext={onNext}
    />
  );
}

function BuildStep({
  lesson,
  sub,
  setSub,
  onDone,
}: {
  lesson: Lesson;
  sub: number;
  setSub: (n: number) => void;
  onDone: () => void;
}) {
  const item = lesson.build[sub];
  const next = () => (sub + 1 < lesson.build.length ? setSub(sub + 1) : onDone());
  if (!item) return null;
  if (item.type === "order") return <OrderBuild key={sub} item={item} onNext={next} />;
  return (
    <Choices
      key={sub}
      prompt={item.promptYue}
      choices={item.choices}
      answer={item.answer}
      explain={item.explain}
      onNext={next}
    />
  );
}

function OrderBuild({ item, onNext }: { item: BuildOrder; onNext: () => void }) {
  const learner = useStore((s) => s.profile?.name);
  const [seed] = useState(() => Math.floor(Math.random() * 0x7fffffff));
  const order = orderTokenIndices(item.tokens, item.answer, seed,
    item.tokens.map((token) => fillLearner(token, learner)),
    item.answer.map((token) => fillLearner(token, learner)));
  const [used, setUsed] = useState<number[]>([]);
  const [done, setDone] = useState(false);
  const built = used.map((i) => item.tokens[i] || "");
  const ok = built.join(" ") === item.answer.join(" ");
  return (
    <>
      <h2>{item.promptYue}</h2>
      <div className="built">
        {built.map((token, i) => (
          <button
            key={`${token}-${i}`}
            className="token"
            type="button"
            onClick={() => { if (!done) setUsed(used.filter((_, j) => j !== i)); }}
          >
            {fillLearner(token, learner)}
          </button>
        ))}
      </div>
      <div className="tokens">
        {order.map((i) => (
          used.includes(i) ? null : (
            <button key={i} className="token" type="button" disabled={done} onClick={() => setUsed([...used, i])}>
              {fillLearner(item.tokens[i], learner)}
            </button>
          )
        ))}
      </div>
      {done && (
        <div className={`result-sheet ${ok ? "good" : "miss"}`} role="status">
          <strong>{ok ? "啱晒" : "差少少"}</strong>
          <p lang="en">{ok ? "順序啱。" : item.answer.join(" ")}</p>
          <button className="btn block" type="button" onClick={onNext}>繼續</button>
        </div>
      )}
      {!done ? (
        <div className="stack">
          <button
            className="btn block"
            type="button"
            disabled={built.length !== item.answer.length}
            onClick={() => {
              setDone(true);
              playSfx(built.join(" ") === item.answer.join(" ") ? "correct" : "wrong");
            }}
          >
            對一對
          </button>
          <button className="btn ghost block" type="button" onClick={onNext}>跳過呢題</button>
        </div>
      ) : null}
    </>
  );
}

function Shadow({ lesson, onNext }: { lesson: Lesson; onNext: () => void }) {
  const learner = useStore((s) => s.profile?.name);
  const line = lesson.dialogue.find((row) => row.id === lesson.shadow.lineId) || lesson.dialogue[0];
  const script = fillLearner(line.text, learner);
  const keywords = shadowKeywords(script);
  return (
    <>
      <p className="who">跟住讀</p>
      <p className="line" lang="en">{fillLearner(line.text, learner)}</p>
      <GlossLine text={fillLearner(line.glossYue, learner)} hidden={line.hideGloss} />
      <div className="row-btns">
        <button className="btn quiet" type="button" onClick={() => playAsset(line.audio)}>聽</button>
        <button className="btn ghost" type="button" onClick={() => playAsset(line.audioSlow)}>慢速</button>
      </div>
      <SpeakBox
        expect={script}
        keywords={keywords}
        modelAudio={line.audio}
        modelSlow={line.audioSlow}
        tip={shadowTip(lesson)}
      />
      <button className="btn block" type="button" onClick={onNext}>跟完，去砌句</button>
    </>
  );
}

function RoleBeat({
  lesson,
  sub,
  setSub,
  onDone,
}: {
  lesson: Lesson;
  sub: number;
  setSub: (n: number) => void;
  onDone: () => void;
}) {
  const learner = useStore((s) => s.profile?.name);
  const turn = lesson.roleplay.turns[sub];
  if (!turn) return null;
  return (
    <>
      <p className="fine">{lesson.roleplay.intro}</p>
      <p className="who">{turn.partner} · {sub + 1} / 3</p>
      <p className="line" lang="en">{turn.line}</p>
      <div className="row-btns">
        <button className="btn quiet" type="button" onClick={() => playAsset(turn.audio)}>聽 {turn.partner}</button>
        <button className="btn ghost" type="button" onClick={() => playAsset(turn.audioSlow)}>慢速</button>
      </div>
      <SpeakBox
        key={sub}
        expect={fillLearner(turn.expect, learner)}
        independentFirst={/^B[12]/.test(lesson.cefr || "")}
        keywords={turn.keywords.map((word) => fillLearner(word, learner))}
        modelAudio={turn.modelAudio}
        modelSlow={turn.modelSlow}
        tip={roleTip(lesson.roleplay.you)}
      />
      <button
        className="btn block"
        type="button"
        onClick={() => {
          stopAudio();
          if (sub < lesson.roleplay.turns.length - 1) setSub(sub + 1);
          else onDone();
        }}
      >
        {sub < lesson.roleplay.turns.length - 1 ? "下一句" : "去小測"}
      </button>
    </>
  );
}

export function QuizStep({
  item,
  lesson,
  onResult,
  onNext,
  onSkip,
}: {
  item: QuizItem;
  lesson: Lesson;
  onResult: (correct: boolean) => void;
  onNext: () => void;
  onSkip: () => void;
}) {
  const lemma = item.lemma ? lexById[item.lemma] : undefined;
  const audio = useListening();
  const listening = item.type === "listen";
  const clip = listening && lemma ? wordAudio[lemma.id] : undefined;
  const [answered, setAnswered] = useState(false);
  const explain = quizFeedback(item, lesson.lemmas, lexById);
  function contrast(choice: string) {
    if (!listening || !lemma || !clip) return;
    const other = contrastWord(choice, lesson, lexicon.items, wordAudio);
    if (other && other !== lemma.id) return [lemma.id, other];
  }
  return (
    <>
      {clip && <div className="row-btns">
        <button className="btn quiet" type="button" onClick={() => audio.play(clip.audio)}>播放</button>
        <button className="btn ghost" type="button" onClick={() => audio.play(clip.audioSlow)}>慢速重播</button>
      </div>}
      {listening && (!clip || audio.state === "error") && (
        <p role="alert">播唔到錄音。可以再試，或者跳過呢題。</p>
      )}
      {listening && !answered && clip && audio.state === "idle" && <p className="fine">先撳播放，聽完再揀答案。</p>}
      {audio.state === "playing" && <p className="fine" role="status">播放中…</p>}
      <Choices
        blocked={listening && audio.state !== "ready"}
        contrast={contrast}
        prompt={item.prompt}
        choices={item.choices}
        answer={item.answer}
        explain={explain}
        onResult={(ok) => {
          setAnswered(true);
          onResult(ok);
        }}
        onSkip={() => { audio.reset(); onSkip(); }}
        onNext={() => { audio.reset(); onNext(); }}
      />
    </>
  );
}

function Sound({ lesson, onNext }: { lesson: Lesson; onNext: () => void }) {
  return (
    <>
      <p className="ipa">{lesson.sound.ipa}</p>
      <h2>{lesson.sound.title}</h2>
      <div className="mouths">
        {mouthsFor(lesson.sound.ipa).map((kind) => (
          <Mouth key={kind} kind={kind} />
        ))}
      </div>
      <p className="note">{lesson.sound.note}</p>
      {lesson.sound.pairs.map((pair) => {
        const a = lexById[pair.a];
        const b = lexById[pair.b];
        if (!a || !b) return null;
        return (
          <div className="pair" key={`${pair.a}-${pair.b}`}>
            <button className="choice" type="button" onClick={() => playAsset(wordAudio[a.id].audio)}>
              <span lang="en">{a.lemma}</span>
              <span className="ipa">{wordPronunciation(a)}</span>
            </button>
            <button className="choice" type="button" onClick={() => playAsset(wordAudio[b.id].audio)}>
              <span lang="en">{b.lemma}</span>
              <span className="ipa">{wordPronunciation(b)}</span>
            </button>
          </div>
        );
      })}
      <div className="tokens">
        {lesson.sound.drill.map((id) => {
          const item = lexById[id];
          if (!item) return null;
          return (
            <button key={id} className="token" type="button" onClick={() => playAsset(wordAudio[item.id].audioSlow)} lang="en">
              {item.lemma}
            </button>
          );
        })}
      </div>
      <button className="btn block" type="button" onClick={onNext}>去溫習</button>
    </>
  );
}

function Recap({ lesson, score, answered, repeat, onNext }: { lesson: Lesson; score: number; answered: number; repeat: boolean; onNext: () => void }) {
  const profile = useStore((s) => s.profile);
  const progress = useStore(s => s.progress);
  const next = nextLessonAfter(lesson, profile?.goal, progress, profile?.level, profile?.soundCheck?.scores);
  useEffect(() => {
    playSfx("complete");
  }, []);
  const allDone = SHIPPED.every(id => progress[id]);
  const tally = quizRecapLine(score, lesson.quiz.length, answered);
  return (
    <>
      <Milestone id={lesson.id} repeat={repeat} />
      {allDone && <a className="btn block" href="#/review">去練習</a>}
      {!allDone && next && profile && !progress[next.id] && isLessonOpen(next.id, profile.goal, progress) &&
        <a className="btn block onward" href={"#/lesson/" + next.id}>
          <img src={asset(next.hero)} alt="" width={50} height={50} />
          <span>直接開始 {next.id}<strong>{next.titleYue}</strong></span>
          <span aria-hidden="true">›</span>
        </a>}
      <p className="fine">今課練習目標</p>
      <h2>{practicePrompt(lesson.canDoYue)}</h2>
      <p className="note">完成課堂流程唔代表口語同發音已達標。可以再唔睇提示講一次，確認自己熟唔熟。</p>
      <p className="lede">{tally}</p>
      <div className="pills recap-pills">
        <span className="pill">已答 {answered} / {lesson.quiz.length} 題</span>
        {profile && <span className="pill">{profile.xp} XP</span>}
        {profile && <span className="pill">連續 {profile.streak} 日</span>}
      </div>
      <TransferPractice key={lesson.id} id={lesson.id} />
      <div className="card-list">
        {lesson.lemmas.slice(0, 6).map((id) => {
          const item = lexById[id];
          if (!item) return null;
          return (
            <WordButton key={id} className="word-row" id={id}>
              <span lang="en">{item.lemma}</span>
              <span className="ipa">{wordPronunciation(item)}</span>
            </WordButton>
          );
        })}
      </div>
      <a className="btn ghost block" href={`#/vocab/lesson-${lesson.id}`}>溫習呢課生字</a>
      {!allDone && <button className="btn block" type="button" onClick={onNext}>下一課</button>}
    </>
  );
}

function NextBeat({ lesson }: { lesson: Lesson }) {
  const profile = useStore((s) => s.profile);
  const progress = useStore((s) => s.progress);
  const nxt = nextLessonAfter(lesson, profile?.goal, progress, profile?.level, profile?.soundCheck?.scores);
  if (!nxt || !profile) {
    return (
      <>
        <h2>今晚就到呢度</h2>
        <p className="lede">呢條學習路徑暫時冇下一課。你可以返路徑揀其他課，或者去練習溫習到期嘅生字卡。</p>
        <a className="btn block" href="#/">返路徑</a>
      </>
    );
  }
  const open = isLessonOpen(nxt.id, profile.goal, progress);
  return (
    <>
      <p className="who">下一課</p>
      <h2>{nxt.titleYue}</h2>
      <p className="lede">{practicePrompt(nxt.canDoYue)}</p>
      {open ? (
        <a className="btn block" href={`#/lesson/${nxt.id}`}>開始</a>
      ) : (
        <p className="note">下一課仲鎖住。返路徑就見到鎖。</p>
      )}
      <a className="btn ghost block" href="#/">返路徑</a>
    </>
  );
}

function lexForWord(word: string): LexItem | undefined {
  const key = word.toLowerCase();
  return Object.values(lexById).find((item) => item.lemma.toLowerCase() === key);
}

function StressChips({ item }: { item: LexItem }) {
  const parts = stressSplit(item.syllables, item.stress);
  return (
    <span className="stress-word" lang="en">
      {parts.map((part, index) => (
        <span key={`${part.text}-${index}`}>
          {index > 0 ? "·" : ""}
          <b className={part.stressed ? "stress" : ""}>{part.stressed ? part.text.toUpperCase() : part.text}</b>
        </span>
      ))}
    </span>
  );
}

function KaraokeLine({ text, active }: { text: string; active: number }) {
  const parts = text.split(/([A-Za-z']+)/);
  let wordIndex = 0;
  return (
    <p className="line" lang="en">
      {parts.map((part, index) => {
        if (!/^[A-Za-z']+$/.test(part)) return <span key={index}>{part}</span>;
        const at = wordIndex;
        wordIndex += 1;
        return <span key={index} className={at === active ? "karaoke-on" : ""}>{part}</span>;
      })}
    </p>
  );
}

function SpeakBox({
  expect,
  keywords,
  modelAudio,
  modelSlow,
  tip,
  independentFirst = false,
}: {
  expect: string;
  keywords: string[];
  modelAudio: string;
  modelSlow: string;
  tip: string;
  independentFirst?: boolean;
}) {
  const [showModel, setShowModel] = useState(!independentFirst);
  const [mode, setMode] = useState<"speech" | "record">(() => (getRecognizer() ? "speech" : "record"));
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [userUrl, setUserUrl] = useState("");
  const [recording, setRecording] = useState(false);
  const [micError, setMicError] = useState(false);
  const [starting, setStarting] = useState(false);
  const micRef = useRef<ReturnType<typeof createMic> | null>(null);
  const speechRef = useRef<{ stop: () => void } | null>(null);
  const [karaAt, setKaraAt] = useState(-1);
  const karaRaf = useRef(0);

  useEffect(() => () => cancelAnimationFrame(karaRaf.current), []);

  function playKaraoke(path: string) {
    cancelAnimationFrame(karaRaf.current);
    setKaraAt(-1);
    const node = playAsset(path);
    const run = () => {
      const duration = node.duration;
      if (!duration || !Number.isFinite(duration)) return;
      const spans = karaokeSpans(expect, duration);
      const started = performance.now();
      const tick = () => {
        const t = (performance.now() - started) / 1000;
        let at = -1;
        for (let i = 0; i < spans.length; i += 1) {
          if (t >= spans[i].start && t < spans[i].end) at = i;
        }
        setKaraAt(at);
        if (t < duration) karaRaf.current = requestAnimationFrame(tick);
        else setKaraAt(-1);
      };
      karaRaf.current = requestAnimationFrame(tick);
    };
    if (node.readyState >= 1 && Number.isFinite(node.duration)) run();
    else node.addEventListener("loadedmetadata", run, { once: true });
  }

  // Revoke each take's URL once it is replaced or the screen closes.
  useEffect(() => {
    return () => {
      if (userUrl) URL.revokeObjectURL(userUrl);
    };
  }, [userUrl]);

  // The microphone helper lives as long as this effect: made on setup, disposed on
  // cleanup, so React StrictMode's setup, cleanup, setup in development leaves a
  // working one. Closing the screen turns the microphone off, including a stream
  // still on its way.
  useEffect(() => {
    const mic = createMic({
      getStream: () => navigator.mediaDevices.getUserMedia({ audio: true }),
      makeRecorder: (stream) => {
        const mime = recorderMime();
        return mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
      },
      onStart: () => setRecording(true),
      onTake: (blob) => {
        setRecording(false);
        setUserUrl(URL.createObjectURL(blob));
      },
      onError: () => {
        setRecording(false);
        setMicError(true);
      },
    });
    micRef.current = mic;
    return () => {
      try { speechRef.current?.stop(); } catch { /* already stopped */ }
      mic.dispose();
      if (micRef.current === mic) micRef.current = null;
    };
  }, []);

  function stopSpeech() {
    try { speechRef.current?.stop(); } catch { /* already stopped */ }
    speechRef.current = null;
    setListening(false);
  }

  function stopRecord() {
    micRef.current?.stop();
    setRecording(false);
  }

  function startSpeech() {
    stopAudio();
    setTranscript("");
    const Ctor = getRecognizer();
    if (!Ctor) {
      setMode("record");
      return;
    }
    try {
      const rec = new Ctor();
      speechRef.current = rec;
      rec.lang = "en-US";
      rec.interimResults = true;
      rec.continuous = false;
      rec.onresult = (ev) => {
        const result = ev as unknown as { results: ArrayLike<{ 0: { transcript: string } }> };
        let text = "";
        for (let i = 0; i < result.results.length; i += 1) text += `${result.results[i][0].transcript} `;
        setTranscript(text.trim());
      };
      rec.onerror = () => {
        setListening(false);
        setMode("record");
      };
      rec.onend = () => setListening(false);
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
      setMode("record");
    }
  }

  async function toggleRecord() {
    const mic = micRef.current;
    if (!mic) return;
    if (mic.recording) {
      stopRecord();
      return;
    }
    if (mic.pending) return;
    stopAudio();
    setMicError(false);
    setStarting(true);
    try {
      await mic.start();
    } finally {
      setStarting(false);
    }
  }

  const hits = keywordHits(transcript, keywords);
  const canSpeak = Boolean(getRecognizer());
  return (
    <div className="stack">
      {!showModel && <button className="btn ghost" type="button" onClick={() => setShowModel(true)}>自己試答，再睇示範</button>}
      {showModel && <>
      <p className="who">你可以講</p>
      <KaraokeLine text={expect} active={karaAt} />
      <div className="stress-row">
        {keywords.map((word) => {
          const item = lexForWord(word);
          if (!item) return null;
          return (
            <span key={item.id} className="stress-pair">
              <StressChips item={item} />
              <span className="ipa">{item.ipa}</span>
            </span>
          );
        })}
      </div>
      </>}
      {mode === "record" && (
        <p className="note">錄一次就得。撳「聽我」，再撳「聽模範」，輪流聽。部機唔使識即時辨認。</p>
      )}
      {mode === "speech" ? (
        <button className="btn teal block" type="button" onClick={startSpeech} disabled={listening}>
          {listening ? "聽緊你講…" : "開始講"}
        </button>
      ) : (
        <button className="btn teal block" type="button" onClick={() => void toggleRecord()} disabled={starting && !recording}>
          {recording ? "停錄音" : "錄音，同模範比較"}
        </button>
      )}
      <p className="mic-state">{micError ? "咪開唔到" : recording || listening ? "錄音緊" : userUrl || transcript ? "可以比較" : "未錄"}</p>
      {recording && (
        <div className="wave" aria-hidden="true">
          <span /><span /><span /><span /><span />
        </div>
      )}
      {mode === "speech" ? (
        <button className="btn ghost block" type="button" onClick={() => { stopSpeech(); setMode("record"); }}>
          改為錄音比較
        </button>
      ) : canSpeak ? (
        <button className="btn ghost block" type="button" onClick={() => { stopRecord(); setMode("speech"); }}>
          改為即時講
        </button>
      ) : null}
      {transcript && <p className="fine">核對用詞，發音要重聽錄音比較。</p>}
      {transcript && (
        <p className="fine">
          聽到：<span lang="en">{transcript}</span>
          {keywords.length ? ` · 關鍵 ${hits.length}/${keywords.length}` : ""}
        </p>
      )}
      <div className="row-btns">
        {(userUrl || transcript) && (
          <button className="btn ghost" type="button" onClick={() => {
            setUserUrl((prev) => {
              if (prev) URL.revokeObjectURL(prev);
              return "";
            });
            setTranscript("");
          }}>再錄一次</button>
        )}
        {userUrl && (
          <button className="btn quiet" type="button" onClick={() => playUrl(userUrl)}>聽我</button>
        )}
        {showModel && <>
        <button className="btn quiet" type="button" onClick={() => playAsset(modelAudio)}>聽模範</button>
        <button className="btn ghost" type="button" onClick={() => playAsset(modelSlow)}>慢速模範</button>
        <button className="btn ghost" type="button" onClick={() => playKaraoke(modelSlow)}>慢速逐字</button>
        </>}
      </div>
      {micError && <p className="note">咪開唔到。你可以聽模範，然後繼續。呢課唔會卡住。</p>}
      <p className="fine">{tip}</p>
    </div>
  );
}
