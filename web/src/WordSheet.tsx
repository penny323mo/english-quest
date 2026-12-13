import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { stopAudio } from "./media";

const ShowWord = createContext<(id: string, source: HTMLElement) => void>(() => {});

export function WordButton({ id, children, className }: { id: string; children: ReactNode; className: string }) {
  const show = useContext(ShowWord);
  return <button type="button" aria-haspopup="dialog" className={className}
    onClick={event => show(id, event.currentTarget)}>{children}</button>;
}

export function WordSheet({ children, detail }: { children: ReactNode; detail: (id: string) => ReactNode }) {
  const [id, setId] = useState("");
  const sheet = useRef<HTMLDialogElement>(null);
  const source = useRef<HTMLElement | null>(null);
  function show(next: string, button: HTMLElement) {
    const dialog = sheet.current!;
    stopAudio();
    if (!dialog.open) {
      source.current = button;
      dialog.showModal();
    }
    dialog.scrollTop = 0;
    dialog.querySelector("button")?.focus({preventScroll: true});
    setId(next);
  }
  useEffect(() => {
    const close = () => sheet.current?.close();
    window.addEventListener("hashchange", close);
    return () => window.removeEventListener("hashchange", close);
  }, []);
  return <ShowWord.Provider value={show}>
    {children}
    <dialog className="word-sheet" ref={sheet} aria-label="生字發音"
      onClick={event => { if (event.target === event.currentTarget) event.currentTarget.close(); }}
      onClose={() => {
        stopAudio();
        setId("");
        source.current?.focus({preventScroll:true});
        source.current = null;
      }}>
      <div className="sheet-grip"><button type="button" className="btn quiet" onClick={() => sheet.current?.close()}>收起詞卡</button></div>
      <div aria-live="polite">{id && detail(id)}</div>
    </dialog>
  </ShowWord.Provider>;
}
