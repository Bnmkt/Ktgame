import { useId } from "react";

export function QuizAudience() {
  const prefix = useId().replace(/:/g, "");
  return <svg className="quiz-stage-audience" viewBox="0 0 1600 900" preserveAspectRatio="none" aria-hidden="true"><defs>
    <g id={`${prefix}-0`}><ellipse cy="-23" rx="10" ry="13"/><path d="M-20 18V-2Q-18-15 0-13Q18-15 20-2V18Z"/></g>
    <g id={`${prefix}-1`}><path d="M-11-18Q-19-43 0-40Q20-40 12-18L8-10H-8Z"/><path d="M-21 19L-16-2Q0-18 16-2L23 19Z"/></g>
    <g id={`${prefix}-2`}><circle cy="-24" r="11"/><path d="M-18 18V-4L-30-14L-34-33L-27-36L-22-21L-9-13H9L23-23L29-42L36-39L31-17L18-3V18Z"/></g>
    <g id={`${prefix}-3`}><ellipse cy="-21" rx="12" ry="11"/><path d="M-22 20L-18 0Q-14-12 0-10Q15-12 19 0L24 20Z"/></g>
  </defs>{[0,1,2,3].map(row => <g key={row} className="quiz-audience-tier" style={{ opacity: .42 + row * .16 }}>
    {[0,1].map(side => <g key={side} transform={side ? "translate(1600 0) scale(-1 1)" : undefined}>{Array.from({ length: 10 }, (_, index) => <use key={index} href={`#${prefix}-${(index + row * 3) % 4}`} transform={`translate(${index * 24 - 12} ${330 + row * 100 + index * 6}) scale(${.7 + row * .1 + index % 3 * .04})`}/>)}<path className="quiz-stage-rail" d={`M0 ${354 + row * 100}L230 ${412 + row * 100}`}/></g>)}
  </g>)}</svg>;
}
