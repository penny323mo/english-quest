// Match complete words and phrases. Speech engines vary punctuation, spacing
// and curly apostrophes, but a suffix in "friendship" is not the word "ship".
function spokenWords(text) {
  return text.toLowerCase().replaceAll("’", "'").match(/[\p{L}\p{N}]+(?:'[\p{L}\p{N}]+)*/gu)?.join(" ") ?? "";
}

export function keywordHits(transcript, keywords) {
  const utterance = " " + spokenWords(transcript) + " ";
  return keywords.filter(word => {
    const phrase = spokenWords(word);
    return phrase.length > 0 && utterance.includes(" " + phrase + " ");
  });
}

export function shadowKeywords(script) {
  return Array.from(new Set(script.match(/[A-Za-z]+(?:['’][A-Za-z]+)*/g)))
    .filter(word => word.length > 3).slice(0, 4);
}
