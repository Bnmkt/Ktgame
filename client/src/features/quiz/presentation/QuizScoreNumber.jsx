import { useEffect, useRef } from "react";
export function QuizScoreNumber({ value }) {
  const element = useRef(null), previous = useRef(value);
  useEffect(() => {
    const from = previous.current; previous.current = value;
    if (!element.current || from === value || matchMedia("(prefers-reduced-motion: reduce)").matches || element.current.closest('[data-quiz-motion="off"]')) { if (element.current) element.current.textContent = value; return; }
    let frame; const start = performance.now();
    const draw = now => { const progress = Math.min(1, (now - start) / 600); if (element.current) element.current.textContent = Math.round(from + (value - from) * (1 - (1 - progress) ** 3)); if (progress < 1) frame = requestAnimationFrame(draw); };
    frame = requestAnimationFrame(draw); return () => cancelAnimationFrame(frame);
  }, [value]);
  return <span ref={element} aria-label={`${value} points`}>{value}</span>;
}
