import { useEffect, useRef, useState } from "react";
import { macauDate } from "./daily.mjs";

// Observer notes stay out of the learner profile, progress backups and XP.
export const revision = __EQ_BUILD__.version + " · " + __EQ_BUILD__.sha;
export type Answers = Record<string, string>;
type Sheet = { id: string; build: string; rows: Answers[]; draft: Answers; order: string[] };
function fields(x: unknown): x is Answers {
  return !!x && typeof x === "object" && !Array.isArray(x) &&
    Object.values(x).every(value => typeof value === "string");
}
function openSheet(key: string, order: () => string[]) {
  const fresh: Sheet = { id: crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, "0"),
    build: revision, rows: [], draft: {}, order: order() };
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(key);
    if (raw === null) return { raw, sheet: fresh, issue: "" };
    const data = JSON.parse(raw);
    if (data && typeof data.id === "string" && typeof data.build === "string" && fields(data.draft)
      && Array.isArray(data.rows) && data.rows.every(fields) && Array.isArray(data.order)
      && data.order.every((value: unknown) => typeof value === "string")) {
      return { raw, sheet: data as Sheet, issue: "" };
    }
    throw new Error();
  } catch {
    return { raw, sheet: fresh, issue: raw === null ? "unavailable" : "invalid" };
  }
}
export function useTrialSheet(section: string, order: () => string[]) {
  const key = "eq-trial-v1-" + section;
  const [initial] = useState(() => openSheet(key, order));
  const raw = useRef(initial.raw);
  const [sheet, setSheet] = useState(initial.sheet);
  const [issue, setIssue] = useState(initial.issue);
  useEffect(() => {
    const changed = (event: StorageEvent) => {
      if ((event.key === key || event.key === null) && event.newValue !== raw.current) setIssue("conflict");
    };
    window.addEventListener("storage", changed);
    return () => window.removeEventListener("storage", changed);
  }, [key]);

  function save(next: Sheet) {
    try {
      if (localStorage.getItem(key) !== raw.current) { setIssue("conflict"); return; }
      const value = JSON.stringify(next);
      localStorage.setItem(key, value);
      raw.current = value;
      setIssue("");
    } catch { setIssue("unavailable"); }
    setSheet(next);
  }
  function clear() {
    if (!confirm("清除呢份試學記錄同草稿？其他試學表同學習進度會保留。")) return;
    try {
      if (localStorage.getItem(key) !== raw.current) { setIssue("conflict"); return; }
      localStorage.removeItem(key);
      raw.current = null;
      setIssue("");
    } catch { setIssue("unavailable"); return; }
    setSheet(openSheet(key, order).sheet);
  }
  const edit = (patch: Answers) => save({ ...sheet, draft: { ...sheet.draft, ...patch } });
  function submit(values: Answers) {
    const now = new Date();
    const entry: Answers = { ...sheet.draft, ...values, date: macauDate(now), time: now.toISOString() };
    save({ ...sheet, rows: [...sheet.rows, entry], draft: { device: entry.device } });
  }
  return { sheet, issue, edit, submit, clear };
}

const columns = ["date", "time", "device", "task", "listen", "read", "file", "speed", "target", "heard",
  "response", "support", "clarity", "note", "overnight", "result"];
function quote(value: string) {
  return '"' + value.replace(/^(\s*[=+@-])/, "'$1").replaceAll('"', '""') + '"';
}
export function downloadSheet(section: string, sheet: Sheet) {
  const records = [
    ["version", "session", "section", ...columns],
    ...sheet.rows.map(row => [sheet.build, sheet.id, section, ...columns.map(name => row[name] || "")]),
  ];
  const csv = records.map(row => row.map(quote).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "english-quest-" + section + "-" + sheet.id + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
