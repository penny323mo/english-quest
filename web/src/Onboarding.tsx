import { useState } from "react";
import { GoalPick } from "./goals";
import { FALLBACK_LEARNER } from "./learner";
import { isTrial } from "./course-worker";
import { blankProfile, useStore } from "./store";
import type { Goal, Level } from "./types";

export function Onboarding() {
  const existing = useStore((s) => s.profile);
  const setProfile = useStore((s) => s.setProfile);
  const [step, setStep] = useState(0);
  const [name, setName] = useState(existing?.name || "");
  // No goal is preselected: the learner picks one (it can be changed later in 設定).
  const [goal, setGoal] = useState<Goal | null>(existing?.goal ?? null);
  const [minutes, setMinutes] = useState<10 | 15 | 20>(existing?.minutes || 15);
  const [level, setLevel] = useState<Level>(existing?.level || "new");

  function finish() {
    if (!goal) return;
    if (existing) {
      useStore.getState().updateProfile({ name: name.trim() || FALLBACK_LEARNER, goal, minutes, level });
    } else {
      setProfile(blankProfile({ name, goal, minutes, level }));
    }
    location.hash = "#/";
  }

  return (
    <section className="screen plain stack">
      <p className="eyebrow">English Quest</p>
      <h1>情景英文</h1>
      {step === 0 && (
        <>
          {isTrial && !existing && <>
            <p className="lede">戴上耳機，聽吓 ship（船）同 sheep（羊）有咩分別。可以重播同慢聽。</p>
            <button className="btn block" type="button" onClick={() => {
              setProfile(blankProfile({ name, goal: "foundation", minutes: 10, level: "new" }));
              location.hash = "#/lesson/F1";
            }}>即試第一課</button>
          </>}
          <p className="lede">{isTrial && !existing ? "想揀自己嘅學習目標？可以用暱稱開始，進度會儲喺呢部機。" : "你部機上記低個名就得。進度唔會上傳。"}</p>
          <label className="stack">
            <span>點稱呼你？</span>
            <input className="field" value={name} placeholder="你的名" maxLength={24} onChange={(e) => setName(e.target.value)} />
          </label>
          <button className="btn block" type="button" onClick={() => setStep(1)}>下一步</button>
        </>
      )}
      {step === 1 && (
        <>
          <h2>你想先練邊樣？</h2>
          <GoalPick value={goal} onChange={setGoal} />
          <p className="fine">{goal ? "之後喺設定可以再改。" : "揀一樣先，之後喺設定可以再改。"}</p>
          <button className="btn block" type="button" disabled={!goal} onClick={() => setStep(2)}>下一步</button>
        </>
      )}
      {step === 2 && (
        <>
          <h2>每日幾多分鐘？</h2>
          <div className="stack">
            {([10, 15, 20] as const).map((n) => (
              <button key={n} className={minutes === n ? "opt on" : "opt"} type="button" onClick={() => setMinutes(n)}>
                <strong>{n} 分鐘</strong>
                <span>{n === 15 ? `啱${name.trim() || "你"}返工前後` : n === 10 ? "趕時間都得" : "想練耐少少"}</span>
              </button>
            ))}
          </div>
          <button className="btn block" type="button" onClick={() => setStep(3)}>下一步</button>
        </>
      )}
      {step === 3 && (
        <>
          <h2>而家英文幾熟？</h2>
          <div className="stack">
            <button className={level === "new" ? "opt on" : "opt"} type="button" onClick={() => setLevel("new")}>
              <strong>初學，只識幾個字</strong>
              <span>先聽兩三個詞，再試講一句</span>
            </button>
            <button className={level === "some" ? "opt on" : "opt"} type="button" onClick={() => setLevel("some")}>
              <strong>聽得多，講得少</strong>
              <span>句子識，音未穩</span>
            </button>
            <button className={level === "work" ? "opt on" : "opt"} type="button" onClick={() => setLevel("work")}>
              <strong>返工有用過</strong>
              <span>想講得更穩、更有禮</span>
            </button>
          </div>
          <button className="btn block" type="button" onClick={finish}>開始</button>
        </>
      )}
      {isTrial && step === 0 && <a className="back" href="./listen.html">幫手盲聽錄音</a>}
      {isTrial && step === 0 && <a className="back" href="#/trial">試學記錄</a>}
      <a className="back" href="#/attributions">出處同授權</a>
    </section>
  );
}
