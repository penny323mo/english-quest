// Use the lesson's own vocabulary sense only when the prompt and the keyed
// meaning both identify it. Sentence translations have authored feedback.
export function quizFeedback(item, lemmas, byId) {
  if (item.explain) return item.explain;
  const word = byId[item.lemma];
  if (item.type === "listen" && word) return `${word.lemma} ${word.ipa} · ${word.glossYue}`;
  if (item.type !== "meaning") return;
  const matches = lemmas.map(id => byId[id]).filter(entry =>
    entry?.glossYue === item.choices[item.answer] && item.prompt.toLowerCase().includes(entry.lemma.toLowerCase())
  );
  if (matches.length !== 1) return;
  const { lemma, glossYue, example, exampleYue } = matches[0];
  return `${lemma} 係「${glossYue}」。${example} ${exampleYue}`;
}

// Resolve homographs against this lesson's words first. If a spelling is
// ambiguous or has no verified recording, leave just the target replay.
export function contrastWord(choice, lesson, lex, clips) {
  const candidates = lex.filter(entry => entry.lemma.toLowerCase() === choice.toLowerCase() && clips[entry.id]?.audio);
  if (candidates.length === 1) return candidates[0].id;
  const local = candidates.filter(entry => lesson.lemmas.includes(entry.id) ||
    lesson.sound.pairs.some(pair => pair.a === entry.id || pair.b === entry.id));
  if (local.length === 1) return local[0].id;
}
