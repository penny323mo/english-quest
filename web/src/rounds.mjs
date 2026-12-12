import { addDays } from "./daily.mjs";

// Keep a changed question from inheriting the result of its previous wording.
export function retryKey(lessonId, index, item) {
  const text = JSON.stringify([item.type, item.lemma, item.prompt, item.choices, item.answer]);
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
  return lessonId + "." + index + "." + (hash >>> 0).toString(36);
}

export function nextRetries(queue, key, correct, today) {
  const row = queue[key];
  if (correct && (!row || today < row.due)) return queue;
  const next = { ...queue };
  if (!correct) next[key] = { due: addDays(today, 1), step: 0 };
  else if (row.step === 0) next[key] = { due: addDays(today, 3), step: 1 };
  else delete next[key];
  return next;
}

export function weekStart(day) {
  return addDays(day, -((new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7));
}

export function variantFor(date) {
  return Math.abs(Date.parse(date + "T00:00:00Z") / 86400000) % 2;
}

// Persist help before revealing it. The first completion fixes the day's result.
// A later unassisted success needs a different situation to count as retention.
export function nextMission(previous, today, event) {
  if (previous?.date === today && previous.outcome !== "help") return previous;
  const record = { ...previous, date: today };
  if (event === "help") return { ...record, outcome: "help" };
  if (previous?.date === today) return { ...record, outcome: "guided" };
  const prior = previous?.solo;
  if (prior && prior < today && variantFor(prior) !== variantFor(today)) record.retained ??= today;
  return { ...record, outcome: "solo", solo: today };
}
