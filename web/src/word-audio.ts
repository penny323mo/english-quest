import manifest from "../../content/word-audio.json";

export const wordAudio: Record<string, { audio: string; audioSlow: string; say: string }> = manifest.items;

// The lexicon teaches the common weak form in context. The standalone clips
// model the strong form, even at slow speed.
const strongForms: Record<string, string> = { "to-prep": "/tuː/", "can-verb": "/kæn/" };
export function wordPronunciation(item: { id: string; ipa: string }) {
  const strong = strongForms[item.id];
  return strong ? `單獨讀 ${strong} · 句中常見弱讀 ${item.ipa}` : item.ipa;
}
