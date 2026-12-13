import { useEffect, useRef, useState } from "react";
import pairs from "../../content/listening-pairs.json";
import { macauDate } from "./daily.mjs";
import { asset, goalNextId, lessonById } from "./data";
import { GOAL_LABEL } from "./goals";
import { OralRecording } from "./learning-steps";
import { useListening } from "./listening";
import { stopAudio } from "./media";
import { recordSoundCheck, useStore } from "./store";
import type { Goal, SoundResult } from "./types";
import "./sound-check.css";

type Pair = typeof pairs[number];
const topics = ["vowel", "greeting", "number"].map(id => pairs.find(p => p.id === id)!);
const labels = { pass:"答啱", miss:"再練", skip:"未試" };
const bridge: Record<Goal, string> = {
  foundation: "由兩個相似嘅音開始，再用完整句打招呼、講時間。",
  daily: "去買電話卡，先聽清楚價錢，再確認收費。",
  travel: "去機場揀座位，聽清楚 seat，再開口講自己想坐邊。",
  restaurant: "去餐廳訂枱，聽到招呼後講人數同時間。",
  work: "接電話先打招呼。聽唔清姓名或回電號碼，請對方再講一次。",
  jewellery: "先同客人打招呼，再聽吓佢想自己睇定需要幫手。",
};

function suggested(scores: SoundResult[]) {
  const missed = scores.indexOf("miss");
  return topics[missed === -1 ? scores.indexOf("skip") : missed];
}

export function CheckLink() {
  const check = useStore(s => s.profile?.soundCheck);
  const focus = check && suggested(check.scores);
  return <a className="sound-link" href={check ? "#/review/result" : "#/review/check"}>
    <span className="sound-icon" aria-hidden="true"><Wave /></span>
    <span>{check ? focus ? "建議先練 · " + focus.name : "睇返起步建議" : "三題搵起點"}</span>
    <span aria-hidden="true">›</span>
  </a>;
}

function Wave() {
  return <svg width="32" height="24" viewBox="0 0 32 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
    <path d="M3 10v4m6-9v14m7-17v20m7-15v10m6-8v6" />
  </svg>;
}

function ListeningQuestion({ pair, done }: { pair: Pair; done: (score: SoundResult) => void }) {
  const [target] = useState(() => pair.clips[Math.floor(Math.random() * pair.clips.length)]);
  const [picked, setPicked] = useState<Pair["clips"][number]>();
  const audio = useListening();
  const header = useRef<HTMLHeadingElement>(null);
  const playing = audio.state === "playing";
  const correct = picked === target;
  useEffect(() => {
    header.current?.focus({preventScroll:true});
    header.current?.closest(".screen")?.scrollTo(0, 0);
    return () => stopAudio();
  }, []);
  return <div className="listen-task">
    <div className="listen-hero">
      <img alt="" src={asset(lessonById[pair.hero].hero)} />
      <div><strong>{pair.name}</strong>
        <h2 ref={header} tabIndex={-1}>你聽到咩意思？</h2></div>
    </div>
    <div className="sound-play">
      <button className="btn" type="button" onClick={() => audio.play(target.audio)}>
        <Wave />{audio.state === "idle" ? "播放錄音" : "再聽一次"}</button>
      <button className="btn ghost" type="button" onClick={() => audio.play(target.audioSlow)}>慢速聽</button>
    </div>
    {audio.state === "error" ? <p className="sound-alert" role="alert">暫時播唔到，可以重播或跳過。</p>
      : !picked && <p className="fine" role="status">{playing ? "播放中，聽完就可以揀。" :
        audio.state === "ready" ? "揀一個意思。" : "先聽錄音，播完先揀答案。"}</p>}
    <div className="sound-options">
      {pair.clips.map(c => <button key={c.id} type="button"
        disabled={!!picked || audio.state !== "ready"} onClick={() => setPicked(c)}
        className={picked && c === target ? "right" : c === picked ? "wrong" : ""}>
        {c.meaning}{picked && (c === target ? " ✓" : c === picked ? " · 你揀咗" : "")}
      </button>)}
    </div>
    {picked ? <>
      <div role="status" className="sound-answer">
        <strong>{correct ? "聽啱咗" : "再聽吓呢句"}</strong>
        <p lang="en">{target.text}</p><p>{target.meaning}</p>
        <p className="fine">{pair.hint}</p>
      </div>
      <button type="button" className="btn block" onClick={() => done(correct ? "pass" : "miss")}>繼續</button>
    </> : <button className="sound-skip" type="button" onClick={() => done("skip")}>跳過呢題</button>}
  </div>;
}

function CheckResult({ scores, again }: { scores: SoundResult[]; again: () => void }) {
  const profile = useStore(s => s.profile)!;
  const progress = useStore(s => s.progress);
  const cursor = useStore(s => s.lessonCursor);
  const tried = scores.filter(s => s !== "skip").length;
  const count = scores.filter(s => s === "pass").length;
  const focus = suggested(scores);
  const track = goalNextId(profile.goal, progress, cursor?.lessonId);
  return <>
    <h1>{tried ? "你嘅起步建議" : "今次未有作答"}</h1>
    {tried ? <>
      <p>答啱 {count} / {tried} · 跳過 {scores.length - tried} 題</p>
      <div className="check-results">
        {topics.map((p,i) => <a key={p.id} href={"#/review/studio/" + p.id}>
          <span>{p.name}</span><strong className={scores[i]}>{labels[scores[i]]}</strong><span aria-hidden="true">›</span>
        </a>)}
      </div>
      <div className="check-plan">
        <h2>{focus ? "先練" + focus.name : "下一步 · " + GOAL_LABEL[profile.goal]}</h2>
        <p>{bridge[profile.goal]}</p>
        {focus && <a className="btn block" href={"#/review/studio/" + focus.id}>練習 · {focus.title}</a>}
        {cursor && <a className="btn block" href={"#/lesson/" + cursor.lessonId}>返去繼續 {cursor.lessonId}</a>}
        {track && track !== cursor?.lessonId && <a className={focus || cursor ? "btn ghost block" : "btn block"} href={"#/lesson/" + track}>
          去 {track} · {lessonById[track].titleYue}</a>}
      </div>
      <p className="fine">只記錄今次聽辨，未評估口語或英文程度。唔會改變課堂成績。</p>
    </> : <p>全部跳過，今次冇計分。可以先聽示範再試。</p>}
    <button type="button" className="btn ghost block" onClick={again}>再試三題</button>
  </>;
}

export function SoundCheck({ showResult }: { showResult: boolean }) {
  const saved = useStore(s => s.profile?.soundCheck);
  const [saving, setSaving] = useState(false);
  const screen = useRef<HTMLElement>(null);
  const [scores, setScores] = useState<SoundResult[]>(() => showResult && saved ? saved.scores : []);
  const index = scores.length;
  const finish = async (score: SoundResult) => {
    const next = [...scores, score];
    if (next.length === topics.length && next.some(s => s !== "skip")) {
      setSaving(true);
      const ok = await recordSoundCheck({ scores:next, date:macauDate() });
      if (!screen.current) return;
      if (ok && !showResult && location.hash === "#/review/check") location.replace("#/review/result");
      setSaving(false);
    }
    setScores(next);
  };
  return <section className="screen plain stack sound-page" ref={screen} key={index}>
    <div className="sound-top"><a href="#/">返路徑</a><a href="#/review/studio">聽講練習室</a></div>
    {saving ? <p role="status">儲存緊結果…</p> : index === topics.length ? <CheckResult scores={scores} again={() => showResult ? location.replace("#/review/check") : setScores([])} /> : <>
      <div className="sound-top"><h1>搵你嘅起步點</h1><span>{index + 1} / 3</span></div>
      <div className="sound-progress" aria-hidden="true">{topics.map((t,i) => <i key={t.id} className={i <= index ? "on" : ""} />)}</div>
      <ListeningQuestion pair={topics[index]} done={finish} />
      <p className="fine">三題聽力練習，可以跳過。只計已答嘅題目。</p>
    </>}
  </section>;
}

function StudioPair({ pair }: { pair: Pair }) {
  const [testing, setTesting] = useState(false);
  const [round, setRound] = useState(0);
  const [recording, setRecording] = useState(false);
  const [take, setTake] = useState(0);
  const [active, setActive] = useState("");
  const audio = useListening();
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    top.current?.closest(".screen")?.scrollTo(0, 0);
    return () => stopAudio();
  }, [testing, round]);
  useEffect(() => {
    // A pending permission response can arrive after the app leaves the foreground.
    function close() {
      stopAudio();
      setTake(i => i + 1);
      setRecording(false);
      setActive("");
    }
    function visibility() { if (document.hidden) close(); }
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("pagehide", close);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", close);
    };
  }, []);
  useEffect(() => {
    if (recording) setActive("");
  }, [recording]);
  const play = (path: string) => {
    setActive(path);
    audio.play(path);
  };
  if (testing) return <div className="studio-body" ref={top}>
    <ListeningQuestion key={round} pair={pair} done={score => {
      if (score === "skip") setTesting(false);
      else setRound(i => i + 1);
    }} />
    <button className="btn ghost block" type="button" onClick={() => setTesting(false)}>返去對播</button>
    <p className="fine">隨機抽一段，可以重複出現。呢度練習唔改起步結果。</p>
  </div>;

  return <div className="studio-body" ref={top}>
    <label className="stack">揀一組練習
      <select className="field" value={pair.id} onChange={e => { location.hash = "#/review/studio/" + e.target.value; }}>
        {pairs.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}
      </select>
    </label>
    {pair.clips.map((clip,i) => <div className="studio-clip" key={clip.id} role="group" aria-label={clip.text}>
      <div className="clip-copy">
        <span aria-hidden="true">{i === 0 ? "A" : "B"}</span>
        <div><h2 lang="en">{clip.text}</h2>
          <p>{clip.ipa && <span lang="en">{clip.ipa}　</span>}{clip.meaning}</p></div>
      </div>
      <div className="sound-play">
        {[[clip.audio,"原速"],[clip.audioSlow,"慢速"]].map(([path,label]) =>
          <button className="btn" key={path} type="button" onClick={() => play(path)}
            disabled={recording} aria-pressed={active === path && audio.state === "playing"}>
            <Wave />{label}
          </button>)}
      </div>
    </div>)}
    {active && audio.state === "error" && <p className="sound-alert" role="alert">暫時播唔到，請重試。</p>}
    <p className="studio-tip">{pair.hint}</p>
    <OralRecording key={take} onBusy={setRecording} />
    <p className="fine">試吓跟住讀 A 同 B，再重聽比較。錄音只留喺呢頁，轉組、離開或去背景就會清除。唔會自動評分。</p>
    <button className="btn block" type="button" disabled={recording}
      onClick={() => { audio.reset(); setTesting(true); }}>收起原文試聽</button>
  </div>;
}

export function SoundStudio({ id }: { id?: string }) {
  const pair = pairs.find(p => p.id === id) ?? pairs[0];
  const saved = useStore(s => s.profile?.soundCheck);
  return <section className="screen plain stack sound-page">
    <div className="sound-top">
      <a href="#/review">返練習</a>
      <a href={saved ? "#/review/result" : "#/review/check"}>{saved ? "睇起步建議" : "三題搵起點"}</a>
    </div>
    <h1>聽講練習室</h1>
    <StudioPair key={pair.id} pair={pair} />
  </section>;
}
