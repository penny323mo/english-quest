import { useEffect, useState, type CSSProperties } from "react";
import { pathData, SHIPPED } from "./data";
import { useStore } from "./store";
import "./journey.css";

const stages = pathData.units.map(unit => ({
  ...unit, ids: unit.lessons.map(l => l.id).filter(id => SHIPPED.some(open => open === id)),
}));
const skies = ["#99e2f6", "#9ce9d7", "#ffd98d", "#ffb39c", "#c5befb", "#8eb8ee"];
const star = "M0 -11 3 -4 11 -3 5 2 7 10 0 6 -7 10 -5 2 -11 -3 -3 -4Z";

function Harbour({ index, finish }: { index: number; finish: boolean }) {
  return <svg aria-hidden="true" className="harbour" viewBox="0 0 360 158" fill="none">
    <rect width="360" height="158" fill={skies[index]} />
    <circle cx="266" cy="56" r="37" fill="#fff4aa" />
    <g fill="#fff" opacity=".87" className="cloud-bank">
      <path d="M18 50q0-10 15-10c6-22 34-19 37-3q18-3 22 13Z"/>
      <path d="M213 32q1-8 11-8c7-14 24-12 27 1q12 0 14 7Z"/>
    </g>
    <path fill="#79c4c3" d="M0 94q39-33 82-19t54-3q47-25 95 8t85-6q25-20 44-24v70H0Z"/>
    <path fill="#428e9a" d="M0 114V72h12v-9h15v15h9v13h28v-8h10v11h16v-7h10v25h150V94h18V79h9v-6h15v19h9V63h13v-7h6v32h5V76h15v11h8V69h12v45Z"/>
    <g stroke="#346880" strokeWidth="3" strokeLinecap="round">
      <path d="M55 103 62 41 68 103M62 44V13"/>
      <path d="M50 40h24l-6 10H56Z" fill="#fef2bf"/><path d="M53 39q9-10 18 0" fill="#fa8966"/>
      <path d="M-3 103Q39 78 78 98T177 99Q235 75 278 95T363 94" stroke="#f5f4db" strokeWidth="6"/>
      <path d="M30 94v21m45-17v16m214-13v15m42-12v14" stroke="#f5f4db" strokeWidth="5"/>
    </g>
    <path fill="#21afac" d="M0 108q17-4 37 0t38 0 38 0 38 0 38 0 38 0 38 0 38 0 38 0 38 0v54H0Z"/>
    <path d="M0 139q52-16 114 0t140-4q52-14 106-1v24H0Z" fill="#108995"/>
    <g stroke="#f9ffff" strokeWidth="3" strokeLinecap="round">
      <path d="M19 119h21m17 6h19m179-6h16m18 26h21m9-18h22M42 148h30" opacity=".73"/>
      <path d="M107 39q5-2 9 4 1-6 7-7m-28-7q4 0 6 3 1-5 6-5" stroke="#346880"/>
    </g>
    <g className="harbour-boat">
      <ellipse cx="180" cy="142" rx="52" ry="5" fill="#126979" opacity=".5"/>
      <g className="hull" stroke="#173c52" strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round">
        <path d="M222 116V57" /><path d="M222 58q14-10 27 0l-6 6 6 6q-13-7-27 0Z" fill="#ff7253"/>
        <g className="lantern">
          <path d="M150 95q-21-5-20-21m73 19q11-4 14-18" strokeWidth="5"/>
          <path d="M167 52V40a11 11 0 0 1 22 0v12" stroke="#724225" strokeWidth="5"/>
          <rect x="147" y="48" width="62" height="67" rx="21" fill="#ffca4f"/>
          <path d="M148 62q30-8 59 0M151 102h54" stroke="#d38131"/>
          <rect x="155" y="66" width="46" height="33" rx="12" fill="#fff4bc" strokeWidth="2.8"/>
          <path d="M163 79q3-6 6 0m18 0q3-6 6 0m-21 6q6 8 12 0" strokeWidth="3"/>
          <path d="M174 109v6m10-6v6"/><path d="M161 55q7-17 17-10 10-7 18 10Z" fill="#ff8357"/>
          <path d="M160 86h5m26 0h5" stroke="#fb896a"/>
        </g>
        <path fill="#fa7552" d="M119 112q62 4 124-3l-24 26h-75Z"/>
        <path fill="#fff6cf" d="M125 119q50 5 110-1l-6 7q-43 4-97 1Z" stroke="none"/>
        <circle cx="204" cy="122" r="8" fill="#fffdf3"/>
        <circle cx="204" cy="122" r="3" fill="#e95a48" stroke="none"/>
      </g>
      <path d="M122 136q9-5 18 0t18 0m55 0q8-5 17 0t18 0" stroke="#baf8ef" strokeWidth="4" strokeLinecap="round"/>
    </g>
    {(finish ? [[128,28],[229,32],[272,84],[105,85],[181,12]] : [[136,49],[222,32]]).map(([x,y],i) =>
      <g key={i} transform={`translate(${x} ${y})`}>
        <path d={star} className="prize-star" style={{animationDelay: (650+i*115)+"ms"}} fill="#ffda55" stroke="#975627" strokeWidth="1.8"/>
      </g>)}
  </svg>;
}

export function Milestone({ id, repeat }: { id: string; repeat: boolean }) {
  const progress = useStore(s => s.progress);
  const [moving, setMoving] = useState(() => !matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const stop = () => setMoving(false);
    const timeout = window.setTimeout(stop, 2450);
    media.addEventListener("change", stop);
    return () => { clearTimeout(timeout); media.removeEventListener("change", stop); };
  }, []);
  const index = stages.findIndex(stage => stage.ids.includes(id));
  if (index < 0) return null;
  const { ids, title } = stages[index];
  const done = ids.filter(key => progress[key]).length;
  const count = SHIPPED.filter(key => progress[key]).length;
  const finished = done === ids.length;
  const heading = !progress[id] ? "今課練習結束" : repeat ? "重練完成" :
    count === SHIPPED.length ? count + " 課全部完成" : finished ? title + "完成" :
    count === 1 ? "第一課完成" : "已完成 " + count + " 課";
  return <section aria-label="課堂里程碑" className={"voyage" + (moving ? " sailing" : "")}>
    <Harbour index={index} finish={finished && !repeat}/>
    {moving && <button className="skip-voyage" type="button" onClick={() => setMoving(false)}>跳過動畫</button>}
    <div className="landfall" role="status">
      <p className="who">搞掂 · {id}</p>
      <h2>{heading}</h2>
      <p>{title}　{done} / {ids.length}</p>
      <div className="journey-track" aria-hidden="true"><i style={{
        "--before": Math.max(0, done - (!repeat && progress[id] ? 1 : 0)) / ids.length,
        "--after": done / ids.length,
      } as CSSProperties} /></div>
    </div>
  </section>;
}

export function Journey({ current }: { current?: string | null }) {
  const progress = useStore(s => s.progress);
  return <div role="group" aria-label="六段學習旅程" className="ports">
    {stages.map(({id, title, ids}, i) => {
      const n = ids.filter(key => progress[key]).length;
      const finished = n === ids.length;
      return <button key={id} aria-label={title + " " + n + " / " + ids.length}
        aria-current={current && ids.includes(current) ? "step" : undefined}
        onClick={() => {
          const chapter = document.getElementById("stage-" + id) as HTMLDetailsElement;
          chapter.open = true;
          chapter.querySelector("summary")?.focus({preventScroll:true});
          chapter.scrollIntoView({block:"start", behavior:matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth"});
        }}>
        <svg viewBox="0 0 40 40" aria-hidden="true">
          <circle cx="20" cy="20" r="17" fill={finished ? "#ffda68" : "#fff"} stroke="#c6dedf" strokeWidth="3"/>
          <circle cx="20" cy="20" r="17" fill="none" stroke={finished ? "#99541b" : "#118476"} strokeWidth="3" strokeLinecap="round"
            pathLength={100} strokeDasharray={`${100*n/ids.length} 100`} transform="rotate(-90 20 20)"/>
          {finished ? <path d={star} transform="translate(20 20)" fill="#9c561b"/> :
            <text x="20" y="26" fontSize="16" fill="#174757" fontWeight="800" textAnchor="middle">{i+1}</text>}
        </svg>
        <span>{title}</span>
      </button>;
    })}
  </div>;
}
