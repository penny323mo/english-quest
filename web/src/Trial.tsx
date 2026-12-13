import { useEffect } from "react";
import { lessonById } from "./data";
import { useListening } from "./listening";
import { stopAudio } from "./media";
import { useStore } from "./store";
import { downloadSheet, revision, useTrialSheet } from "./trial-records";
import { useMacauDate } from "./use-macau-date";
import { wordAudio } from "./word-audio";
import "./trial.css";

const sections = [
  ["study", "兩日試學", "由第一課開始，隔一晚再試新情境。"],
  ["device", "iPhone 實測", "喺真機試聲音、收咪、離線同下載。"],
  ["practice", "情境實習", "試新場景，再隔日重練。"],
  ["listen", "重點盲聽", "14 段錄音，聽完先睇原文。"],
];
const study = [
  ["F1", "聽聲同認字", "記低學員點搵到第一課。聽聲同認字各試一次，觀察有冇人提示。"],
  ["F2", "介紹自己", "朝早遇到新同事，打招呼同介紹自己。聽唔清對方個名，試吓請佢再講一次。"],
  ["F3", "改時間", "先約朋友四點見。對方話唔得，改約五點。記低兩次回答同對方理解嘅時間。"],
  ["F1-retry", "聽另一對元音", "請學員自己聽完再揀意思。然後用英文要求一個座位，再請朋友坐低。"],
  ["F2-retry", "晚上打招呼", "夜晚到酒店，向接待員打招呼同介紹自己。對方聽唔清，再慢慢講多次。"],
  ["F3-retry", "早餐幾錢，幾點開門？", "早餐賣八蚊，餐廳七點開門。請學員分開回答，留意對方理解到嘅價錢同時間。"],
];
const device = [
  ["聲音", "Safari 播放", "喺真機開第一課。輪流試原速、慢速、快速轉句，再切去其他 App 返嚟。記低有冇疊聲或播唔到。"],
  ["名字", "F2 自我介紹", "聽吓有冇讀啱你個代號。裝置冇英文語音時，留意有冇 Alex 示範同提示。"],
  ["收咪", "拒絕收音", "拒絕用咪，試吓可唔可以跟住示範完成練習。"],
  ["錄音", "跟讀再聽", "允許收音後，錄低一句再聽。試吓錄緊嗰陣切去背景同離開課堂，確認收音已停。"],
  ["下載", "暫停再試", "喺設定下載離線課程。中途斷線，再連線重試，記低顯示嘅狀態。"],
  ["離線", "重新開啟", "顯示下載完成之後，開飛行模式，完全關閉再開返。完成第一課，試原速、慢速、查字同直接入下一課。"],
  ["匯出", "檢查檔案", "下載記錄 CSV，用檔案 App 打開，核對已提交嘅項目有冇漏。"],
];
const practice = [
  ["起點", "三題搵起點", "試慢速同跳過，記低聽錯邊句，同建議係咪對應到困難。"],
  ["聽講", "盲聽同跟讀", "試一組容易混淆嘅音。先盲聽，再跟讀同播返自己把聲。記低要重播幾次。"],
  ["情境", "試另一條路", "喺咖啡店、旅途或職場揀一站，講出要求。換另一個選擇，對方問法有冇唔同？"],
  ["轉用", "條件改變", "試轉機、訂貨或工作安排。臨時改時間或數量，講原因再確認對方理解。"],
  ["隔日", "再試一次", "隔日再入同一站，記低新情境嘅回答、提示同徽章。答返上次錯嘅題目，核對進度同 XP。"],
  ["跟進", "相隔三日", "上次隔日答啱後，再隔三日重試，記低錯題有冇移出隊列。"],
];
const help = ["自己做到", "需要文字或翻譯", "需要示範或旁人幫手", "未做到"];
const scores = ["答啱", "答錯", "未試"];
const clips = ["d9-l5", "j16-l4", "f3-l2", "w1-l7", "t17-l7", "r13-l7", "w3-l4"].flatMap(id => {
  const row = lessonById[id.split("-")[0].toUpperCase()].dialogue.find(line => line.id === id)!;
  return [row.audio, row.audioSlow].map((file, i) => ({
    file, target: row.text, speed: i ? "slow" : "normal", task: id,
  }));
});
function listeningOrder() {
  const first = clips.filter((_, i) => i % 2 === 0).map((_, i) => 2 * i + Math.floor(Math.random() * 2));
  for (let i = first.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [first[i], first[j]] = [first[j], first[i]];
  }
  return first.concat(first.map(i => i ^ 1)).map(i => clips[i].file);
}

function Worksheet({ section }: { section: string }) {
  const today = useMacauDate();
  const audio = useListening();
  useEffect(() => stopAudio, []);
  const blind = section === "listen";
  const hardware = section === "device";
  const steps = hardware ? device : section === "practice" ? practice : study;
  const { sheet, edit, submit, issue, clear } = useTrialSheet(section, blind ? listeningOrder :
    () => section === "study" ? [Math.random() < .5 ? "seat-noun" : "sit-verb"] : []);
  const { draft, rows } = sheet;
  const total = blind ? clips.length : steps.length;
  const clip = blind ? clips.find(c => c.file === sheet.order[rows.length]) : undefined;
  const step = clip ? [clip.file, "第 " + (rows.length + 1) + " 段", "先寫低聽到嘅內容，聽唔清可以照講。做完先開 CSV 對照原文。"] : steps[rows.length];
  const nextDay = section === "study" && rows.length === 3;
  const newWord = wordAudio[sheet.order[0]];
  const waiting = nextDay && today <= rows[2].date;
  const confirmNight = nextDay && !draft.overnight;
  function select(name: string, label: string, choices: string[]) {
    return <div className="trial-choice"><label htmlFor={name}>{label}</label><select id={name} className="field" required value={draft[name] || ""}
      onChange={e => edit({[name]: e.target.value})}>
      <option value="" disabled>請選擇</option>
      {choices.map(c => <option key={c}>{c}</option>)}
    </select></div>;
  }
  const valid = blind ? rows.length <= total && sheet.order.length === total && new Set(sheet.order).size === total &&
    clips.every(c => sheet.order.includes(c.file)) && rows.every((r, i) => r.file === sheet.order[i]) :
    (section !== "study" || ["sit-verb", "seat-noun"].includes(sheet.order[0])) &&
    rows.length <= total && rows.every((r, i) => r.task === steps[i]?.[0]);
  const problem = issue === "invalid" || !valid ? "讀唔到舊記錄，未有覆蓋。請核對之前下載嘅副本。"
    : issue === "conflict" ? "另一頁已改過記錄。請先下載呢頁嘅記錄，再重新整理。"
    : sheet.build !== revision ? "版本已更新。請下載舊記錄，清除後再開新一輪。" : "";
  return <>
    <a className="back" href="#/trial">返回試學記錄</a>
    <h1>{sections.find(s => s[0] === section)?.[1]}</h1>
    <p className="trial-meta">代號 {sheet.id} · 已記錄 {rows.length} / {total}</p>
    <progress max={total} value={rows.length} aria-label="試學記錄進度" />
    {issue === "unavailable" && <p role="alert">暫存失敗。離開前請下載已記錄嘅項目，未提交嘅內容請另存。</p>}
    {problem ? <p role="alert">{problem}</p> : !step ? <p role="status">呢輪已記錄完畢，可以下載。</p> :
      waiting ? <p role="status">第一輪已記低。隔一晚再返嚟，用同一個瀏覽器開呢份表。日期按澳門時間計。</p> :
      confirmNight ? <div className="trial-paper stack">上次記錄係 {rows[2].date}。請先確認學員休息過一晚。
        <button className="btn" onClick={() => edit({overnight: "已確認"})}>確認已經隔咗一晚</button>
      </div> :
      <form className="trial-paper stack" key={step[0]} onSubmit={event => {
        event.preventDefault();
        if ((nextDay && !draft.heard) || (clip && audio.state !== "ready") || !draft.response?.trim()) return;
        audio.reset();
        submit(clip ? { ...clip, heard: draft.response.trim(), response: "" } : {task: step[0], response: draft.response.trim()});
        event.currentTarget.closest("main")?.scrollTo(0, 0);
      }}>
        <h2>{clip ? step[1] : step[0].split("-")[0] + " · " + step[1]}</h2>
        <p>{step[2]}</p>
        {clip && <>
          <button className="btn" type="button" onClick={() => { edit({}); audio.play(clip.file); }}>播放錄音</button>
          {audio.state === "error" && <p role="alert">未能播放。請檢查連線再試。</p>}
          <p role="status">{audio.state === "playing" ? "播放中…" : audio.state === "ready" ? "已播完，可以記低答案。" : "要完整聽完先可以提交。"}</p>
        </>}
        <label>測試裝置<input className="field" required maxLength={80} pattern=".*\S.*" placeholder="例如手機型號、系統同瀏覽器"
          value={draft.device || ""} onChange={e => edit({device: e.target.value})} /></label>
        {step[0] === "F1" && <div className="row-btns">
          {select("listen", "聽聲首次", scores)}{select("read", "認字首次", scores)}
        </div>}
        {nextDay && <div className="stack">
          <button className="btn" type="button" onClick={() => audio.play(newWord.audio)}>播放新詞</button>
          {audio.state === "error" && <p role="alert">未能播放，請再試。未計答案。</p>}
          <div className="row-btns">{["座位", "坐低"].map(option =>
            <button type="button" key={option} className="btn ghost" disabled={audio.state !== "ready" || !!draft.heard}
              onClick={() => edit({heard: option, target: newWord.say, file: newWord.audio, speed: "normal"})}>{option}</button>
          )}</div>
          <p role="status">{draft.heard ? "首次揀咗「" + draft.heard + "」" : "播完先可以揀。只記第一次選擇。"}</p>
        </div>}
        <div><label htmlFor="response">{clip ? "聽到嘅英文" : hardware ? "實際情況" : "實際講法同對方理解"}</label><textarea id="response" className="field" rows={3} required maxLength={1500} placeholder={clip ? "聽唔清可以寫「聽唔清」" : "用代號代替真名，未答可以寫「未答」"}
          value={draft.response || ""} onChange={e => edit({response: e.target.value})} /></div>
        {clip ? select("clarity", "清晰度", ["一次聽得清", "重播先聽得清", "仍然聽唔清"]) : hardware ? select("result", "實測結果", ["成功", "失敗", "未試"]) : select("support", "需要幾多幫手？", help)}
        <label>補充觀察（選填）<input className="field" maxLength={500} value={draft.note || ""} onChange={e => edit({note: e.target.value})} /></label>
        <button className="btn" disabled={!draft.response?.trim() || (nextDay && !draft.heard) ||
          (blind && (!draft.clarity || audio.state !== "ready"))}>記低呢項</button>
      </form>}
    <p className="fine" role="status">{!issue && !problem && draft.response ? "草稿已暫存。 " : ""}CSV 只包括已記錄嘅項目。</p>
    <button className="btn ghost" disabled={!rows.length} onClick={() => downloadSheet(section, sheet)}>下載記錄 CSV</button>
    <a href="?trial=1#/">返去試玩課堂</a>
    <button className="back" disabled={issue === "conflict"} onClick={() => { audio.reset(); clear(); }}>清除呢份記錄</button>
  </>;
}

export default function Trial({ section }: { section?: string }) {
  const profile = useStore(s => s.profile);
  return <div className="phone"><main className="screen plain stack trial">
    <p className="eyebrow">English Quest · {revision}</p>
    {section ? <Worksheet section={section} /> : <>
      <h1>試學記錄</h1>
      <p>揀一項開始。用同一個瀏覽器返嚟，就可以接住填。只用代號，唔好寫真名。</p>
      {sections.map(([id, title, info], i) => <a key={id} className="trial-paper trial-link" href={"#/trial/" + id} aria-label={title}>
        <span aria-hidden="true">0{i + 1}</span><div><h2>{title}</h2><p>{info}</p></div>
      </a>)}
      <a className="btn" href={profile ? "#/profile" : "?trial=1#/"}>{profile ? "返去我" : "返去試玩課堂"}</a>
      <p className="fine">記錄只喺呢個瀏覽器，唔會自動上傳，亦唔計入課堂進度或 XP。請自行下載交畀觀察者。</p>
    </>}
  </main></div>;
}
