"""Check the English passed to Kokoro without requiring a voice model in unit tests."""
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from types import SimpleNamespace

sys.path.insert(0, "scripts")
sys.modules["piper"] = SimpleNamespace(PiperVoice=object)
sys.modules["piper.config"] = SimpleNamespace(SynthesisConfig=object)
sys.modules["piper.phonemize_espeak"] = SimpleNamespace(
    EspeakPhonemizer=lambda: SimpleNamespace(phonemize=lambda lang, word: [list(word)]))
sys.modules["sherpa_onnx"] = SimpleNamespace(
    OfflineTtsKokoroModelConfig=SimpleNamespace,
    OfflineTtsModelConfig=SimpleNamespace,
    OfflineTtsConfig=SimpleNamespace,
    OfflineTts=lambda config: config,
)
import render_audio as ra

with TemporaryDirectory() as tmp:
    root = Path(tmp)
    ra.TMP = root
    (root / "tokens.txt").write_text("".join(
        f"{token} {index}\n" for index, token in enumerate("abcdefghijklmnopqrstuvwxyzɹˈːʌɪ")))
    line = "Should we offer her a full [[ɹˈiːfʌnd]]?"
    items = ["[[ˈɪt]]", line, "A [[ɹˈiːfʌnd]] for [[ˈɪt]].", "Can I refund it?"]
    voice = ra.WordVoice(root, 5, items)
    words = dict(s.split(" ", 1) for s in (root / "kokoro-words-lexicon.txt").read_text().splitlines())
    def spoken(text):
        return voice.placeholder.get(text, text)
    it = spoken(items[0])
    refund = spoken(line).split()[-1].rstrip("?")
    assert spoken(line) == f"Should we offer her a full {refund}?"
    assert words[refund] == "ɹ ˈ i ː f ʌ n d"
    assert spoken(items[2]) == f"A {refund} for {it}."
    assert words[it] == "ˈ ɪ t"
    assert spoken(items[3]) == items[3] and words["refund"] == "r e f u n d"
