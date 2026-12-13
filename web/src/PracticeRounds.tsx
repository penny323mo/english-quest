import { useEffect, useRef, useState } from "react";
import scenes from "../../content/missions.json";
import { asset, lessonById } from "./data";
import { stopAudio } from "./media";
import { useListening } from "./listening";
import { useStore } from "./store";
import { useMacauDate } from "./use-macau-date";
import { retryKey, variantFor, weekStart, type RetryQueue } from "./rounds.mjs";
import { seededOrder } from "./choice-order.js";
import { CheckLink, SoundCheck } from "./SoundCheck";
import { QuizStep } from "./Lesson";
import { playSfx } from "./sfx";
import "./practice.css";

type Scene = typeof scenes[number];
type Path = Scene["variants"][number]["paths"][number];
type Clip = Path["choice"];
type Miss = Path["misses"][number];

function questions(queue?: RetryQueue) {
  return Object.entries(queue ?? {}).flatMap(([key, row]) => {
    const [id, position] = key.split(".");
    const lesson = lessonById[id];
    const item = lesson?.quiz[Number(position)];
    if (!item || retryKey(id, Number(position), item) !== key) return [];
    return [{ key, lesson, item, ...row }];
  }).sort((a, b) => a.due.localeCompare(b.due));
}

export function PracticeLink() {
  const day = useMacauDate();
  const due = questions(useStore(s => s.profile?.retries)).filter(q => q.due <= day).length;
  return <a className="practice-link" href={due ? "#/review/mistakes" : "#/review"}>
    <strong>{due ? "錯題重練" : "本週情境挑戰"}</strong>
    <span>{due ? "今日有 " + due + " 題" : "咖啡店、旅行同職場"} ›</span>
  </a>;
}

export function PracticeHub({ dueWords }: { dueWords: number }) {
  const day = useMacauDate();
  const records = useStore(s => s.profile?.missions);
  const queue = questions(useStore(s => s.profile?.retries));
  const due = queue.filter(q => q.due <= day).length;
  const monday = weekStart(day);
  const count = scenes.filter(({ id }) => {
    const last = records?.[id]?.solo;
    return last && last >= monday && last <= day;
  }).length;
  return <div className="practice-hub">
    {dueWords > 0 && <button className="retry-link due-jump" type="button"
      onClick={() => document.getElementById("review-words")?.focus()}>
      <strong>溫習生字</strong><span>到期 {dueWords} 張 ↓</span>
    </button>}
    <div className="week-label"><span>今個星期 · {monday.slice(5).replace("-", "/")} 起</span>
      <strong>本週自己揀啱 {count} / 3</strong></div>
    <h1>本週情境挑戰</h1>
    <p className="fine">揀一句英文解決問題。隔日換個情境，再自己揀啱就有徽章。</p>
    <div className="station-list">
      {scenes.map(scene => {
        const record = records?.[scene.id];
        const current = record?.date === day ? record.outcome : undefined;
        const title = scene.variants[variantFor(day)].title;
        const status = current === "solo" ? "今日自己揀啱" : current === "guided" ? "今日用提示完成"
          : current === "help" ? "提示已開" : "";
        return <a key={scene.id} className="station" href={"#/review/" + scene.id}>
          <img src={asset(lessonById[scene.lesson].hero)} alt="" />
          <div>
            <span className="station-topic">{scene.level} · {scene.title}</span>
            <strong>{title}</strong>
            {status && <small>{status}</small>}
            {record?.retained && <small className="retained">★ {scene.badge} · 隔日再做到</small>}
          </div>
          <span aria-hidden="true">›</span>
        </a>;
      })}
    </div>
    <a className="retry-link" href="#/review/studio"><strong>聽講練習室</strong><span>聽兩句，自己講 ›</span></a>
    <CheckLink />
    <a className="retry-link studio-entry" href="#/review/mistakes">
      <strong>錯題重練</strong>
      <span>{due ? "今日到期 " + due + " 題" : queue.length ? "預先練 " + queue.length + " 題" : "暫時冇錯題"} ›</span>
    </a>
  </div>;
}

function RetrySession({ day }: { day: string }) {
  const queue = useStore(s => s.profile?.retries);
  const record = useStore(s => s.recordQuiz);
  // Freeze this batch. Answering a question changes its due date immediately,
  // but the feedback must remain on screen until the learner presses 繼續.
  const [batch] = useState(() => {
    const all = questions(queue);
    const due = all.filter(q => q.due <= day);
    return (due.length ? due : all).slice(0, 5);
  });
  const [position, setPosition] = useState(0);
  const [scores, setScores] = useState<boolean[]>([]);
  const q = batch[position];
  const advance = () => setPosition(i => i + 1);
  const scheduled = q && queue?.[q.key];
  const waiting = questions(queue);
  return <section className="screen plain stack practice-round retry-round" key={position}>
    <a className="back" href="#/review">返練習</a>
    {!q ? <>
      <h1>{batch.length ? "今輪完成" : "暫時冇錯題"}</h1>
      {batch.length > 0 && <p>答啱 {scores.filter(Boolean).length} / {scores.length} · 跳過 {batch.length - scores.length} 題</p>}
      <p>{waiting.length ? waiting[0].due <= day ? "仲有到期嘅題目可以重練。" : "下次重練 · " + waiting[0].due
        : "小測答錯嘅題目會喺呢度出現。"}</p>
      <a className="btn block" href="#/review">返去揀練習</a>
    </> : <>
      <p className="kicker">錯題重練 · {position + 1} / {batch.length} · {q.lesson.id}</p>
      <p className="fine">{q.due > day ? "預先練習 · " + q.due + " 再試先計" :
        q.step === 0 ? "第一次重試 · 答啱之後隔三日再試" : "第二次重試 · 答啱就完成呢題"}</p>
      <QuizStep item={q.item} lesson={q.lesson} onSkip={advance} onNext={advance} onResult={correct => {
        setScores(prev => [...prev, correct]);
        if (q.due <= day) record(q.key, correct);
      }} />
      {scheduled?.due !== q.due && <p className="fine" role="status">
        {scheduled ? "下次重練 · " + scheduled.due : "兩次重試都答啱，呢題已經完成。"}
      </p>}
    </>}
  </section>;
}

function Mission({ scene, day }: { scene: Scene; day: string }) {
  const variant = scene.variants[variantFor(day)];
  // All turns share a playback attempt. Switching speaker cancels the previous one.
  const audio = useListening();
  const [active, setActive] = useState<string>();
  function listen(clip: Clip, speaker: string) {
    function play(slow: boolean) {
      setActive(clip.id);
      audio.play("assets/audio/lines/" + clip.id + (slow ? "-slow" : "") + ".mp3");
    }
    return <div className="mission-audio" role="group" aria-label={speaker + "嘅錄音"}>
      <button type="button" onClick={() => play(false)}>聽原句</button>
      <button type="button" onClick={() => play(true)}>慢速聽</button>
      {active === clip.id && audio.state === "error" && <p role="alert">暫時播唔到。可以重試，或者睇字繼續。</p>}
    </div>;
  }
  const [path, setPath] = useState<Path>();
  const [miss, setMiss] = useState<Miss>();
  const [reply, setReply] = useState<Clip>();
  const [showHint, setShowHint] = useState(false);
  const [order] = useState(() => seededOrder(4, Math.floor(Math.random() * 0x7fffffff)));
  const record = useStore(s => s.recordMission);
  const saved = useStore(s => s.profile?.missions?.[scene.id]);
  const status = saved?.date === day ? saved.outcome : undefined;
  const cue = path ? miss ? path.repair : path.question : variant.opening;
  const line = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    line.current?.focus({ preventScroll: true });
    line.current?.closest(".screen")?.scrollTo(0, 0);
  }, [cue.id, miss, reply]);
  function answer(item: Clip | Miss) {
    audio.reset();
    if ("feedback" in item) {
      record(scene.id, "help");
      setMiss(item);
      playSfx("wrong");
    } else {
      record(scene.id, "finish");
      setReply(item);
      playSfx("complete");
    }
  }
  return <section className="screen plain practice-round">
    <div className="round-top"><a className="back" href="#/review">返練習</a>
      <span>{scene.level} · {scene.title}　{reply ? "完成" : path ? "2 / 2" : "1 / 2"}</span></div>
    <div className="round-brief">
      <img src={asset(lessonById[scene.lesson].hero)} alt="" />
      <div><h1>{variant.title}</h1><p>{path?.goal ?? variant.brief}</p></div>
    </div>
    {reply && path ? <div className="round-done stack">
      <p className="kicker">{status === "solo" ? "今日首次完成 · 自己揀啱" : "今日首次完成 · 用提示做到"}</p>
      <h2 ref={line} tabIndex={-1}>{path.result}</h2>
      <p lang="en">{reply.text}</p>
      <p>{reply.yue}</p>
      {listen(reply, "你")}
      <p className="note">{saved?.retained ? "★ " + scene.badge + " · 隔日再做到" :
        "聽日有另一個情境。喺兩個唔同情境自己揀啱，就有「" + scene.badge + "」徽章。"}</p>
      <p className="fine">今次練習揀句，未評估發音。試吓收起畫面，自己講一次。</p>
      <a className="btn block" href="#/review">去下一站</a>
      <button type="button" className="btn ghost" onClick={() => {
        audio.reset(); setReply(undefined); setPath(undefined); setMiss(undefined); setShowHint(false);
      }}>試另一個做法</button>
    </div> : <>
      {path && <div className="player-turn">
        <p lang="en">{path.choice.text}</p>
        {listen(path.choice, "你")}
      </div>}
      {miss && <p className="repair-note" role="status">{miss.feedback}</p>}
      <div className="speaker-turn">
        <img src={asset("assets/art/refs/" + scene.actor + ".webp")} alt="" />
        <div><strong>{scene.speaker}</strong>
          <h2 lang="en" ref={line} tabIndex={-1}>{cue.text}</h2>
          {listen(cue, scene.speaker)}
        </div>
      </div>
      <div className="round-top">
        <h3>{path ? "你會點答？" : "揀一個做法"}</h3>
        <button className="hint-toggle" type="button" aria-expanded={showHint} onClick={() => {
          if (!showHint) record(scene.id, "help");
          setShowHint(!showHint);
        }}>{showHint ? "收起提示" : "睇提示"}</button>
      </div>
      {showHint && <p className="hint-copy">{cue.yue} {path?.hint}</p>}
      <div className="round-options">
        {!path ? variant.paths.map(option => <button className="choice" type="button" key={option.choice.id}
          onClick={() => {audio.reset(); setPath(option); setShowHint(false);}}>
          <span lang="en">{option.choice.text}</span>
          {showHint && <small>{option.choice.yue}</small>}
        </button>) : order.map(i => {
          const item = [...path.replies,...path.misses][i];
          return <button type="button" className="choice" lang="en" key={item.text}
            disabled={miss?.text === item.text} onClick={() => answer(item)}>{item.text}</button>;
        })}
      </div>
      <p className="fine">{status === "help" ? "已用提示，揀啱仍然可以完成。"
        : status ? "今日已完成。重玩唔會改寫首次結果。" : "睇提示或者揀錯後再試，會記做用提示完成。"}</p>
    </>}
  </section>;
}

export function RoundScreen({ id }: { id: string }) {
  const day = useMacauDate();
  const scene = scenes.find(s => s.id === id);
  useEffect(() => () => stopAudio(), [id, day]);
  if (id === "check" || id === "result") return <SoundCheck key={id} showResult={id === "result"} />;
  return scene ? <Mission scene={scene} day={day} key={id+day} /> : <RetrySession day={day} key={day} />;
}
