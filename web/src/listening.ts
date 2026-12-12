import { useEffect, useRef, useState } from "react";
import { asset } from "./data";
import { playUrl, stopAudio } from "./media";

// An answer belongs to one complete clip. Events from a cancelled replay
// (including a late rejection in WebKit) must not unlock its replacement.
export function useListening() {
  const [state, setState] = useState<"idle" | "playing" | "ready" | "error">("idle");
  const attempt = useRef(0);
  useEffect(() => () => { attempt.current++; }, []);

  function reset() {
    attempt.current++;
    stopAudio();
    setState("idle");
  }
  function play(path: string) {
    const token = ++attempt.current;
    setState("playing");
    function finish(result: "error" | "ready") {
      if (attempt.current !== token) return;
      attempt.current++;
      setState(result);
    }
    const failed = () => finish("error");
    const clip = playUrl(asset(path), failed);
    clip.addEventListener("error", failed, { once: true });
    clip.addEventListener("ended", () => finish("ready"), { once: true });
  }
  return { state, reset, play };
}
