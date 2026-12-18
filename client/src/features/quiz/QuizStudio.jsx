import { useEffect, useRef } from "react";
import { useLocale } from "../../locales/LocaleProvider.jsx";
import { quizDurationEstimate, quizDurationLabel } from "./quiz-room-timing.js";
import { Check, Play, ChevronLeft, ChevronRight } from "lucide-react";
import QuizRoundTrack from "./QuizRoundTrack.jsx";
import QuizPoster from "./QuizPoster.jsx";
import { quizRoundQuestions } from "./room-setup.js";
import "./quiz-studio.css";
export default function QuizStudio({ configuration, presets, onSelect, onCreate, disabled, loading, presentation }) {
  const { t } = useLocale();
  const track = useRef(null), scrollTimer = useRef(null), manualScroll = useRef(false);
  const { rules, options } = configuration;
  const selectedIndex = presets.findIndex(row => row.id === configuration.id);
  const counts = quizRoundQuestions(rules.totalQuestions, rules.rounds);
  const perRound = counts.length ? Math.min(...counts) === Math.max(...counts) ? String(counts[0]) : `${Math.min(...counts)} à ${Math.max(...counts)}` : "—";
  useEffect(() => {
    const viewport = track.current;
    if (!viewport) return;
    function center(behavior) {
      const card = viewport.children[selectedIndex];
      if (!card) return;
      manualScroll.current = false;
      viewport.scrollTo({left:card.offsetLeft-(viewport.clientWidth-card.offsetWidth)/2,behavior});
    }
    center(window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');
    const observer = new ResizeObserver(() => center('auto')); observer.observe(viewport);
    return () => { observer.disconnect(); clearTimeout(scrollTimer.current); };
  }, [selectedIndex, presets.length]);
  function select(index, focus=false) {
    if (index < 0 || index >= presets.length) return;
    manualScroll.current = false; onSelect(presets[index].id);
    if (focus) track.current?.children[index]?.focus({preventScroll:true});
  }
  function settle() {
    clearTimeout(scrollTimer.current);
    if (!manualScroll.current) return;
    scrollTimer.current = setTimeout(() => {
      const viewport=track.current; if (!viewport || !manualScroll.current) return;
      const center=viewport.scrollLeft+viewport.clientWidth/2;
      const index=[...viewport.children].reduce((best,card,index,rows)=>Math.abs(card.offsetLeft+card.offsetWidth/2-center)<Math.abs(rows[best].offsetLeft+rows[best].offsetWidth/2-center)?index:best,0);
      select(index);
    },160);
  }
  return <section className="quiz-studio" aria-labelledby="quiz-studio-title">
    <div className="quiz-studio-lights" aria-hidden="true">{Array.from({length:6},(_,i)=><i key={i} style={{"--quiz-projector":i}}/>)}</div>
    <h1 id="quiz-studio-title">{t("Choisissez votre émission")}</h1>
    {!!presets.length && <div className="quiz-program-carousel" role="region" aria-roledescription={t("Carrousel")} aria-label={t("Émissions KT Quiz")}>
      <div className="quiz-studio-presets" ref={track} onScroll={settle} onPointerDown={()=>{manualScroll.current=true;}} onWheel={()=>{manualScroll.current=true;}} onKeyDown={event=>{
        const index=event.key==='ArrowLeft'?selectedIndex-1:event.key==='ArrowRight'?selectedIndex+1:event.key==='Home'?0:event.key==='End'?presets.length-1:null;
        if(index!==null){event.preventDefault();select(index,true);}
      }}>{presets.map((row,index) => <button type="button" className="quiz-program-card" key={row.id} aria-pressed={configuration.id === row.id} tabIndex={configuration.id===row.id?0:-1} data-quiz-available={row.playable!==false} onClick={() => select(index)}>
        <QuizPoster ambience={row} index={index}/><span className="quiz-program-copy"><strong>{row.name}</strong><small>{row.rules.rounds} {t("manches")} · {row.rules.totalQuestions} {t("questions")} · ≈ {quizDurationLabel(quizDurationEstimate(row, presentation))}</small>{row.playable===false && <span className="quiz-program-unavailable">{t("Indisponible")} · {row.availableQuestions} / {row.rules.totalQuestions} {t("questions disponibles")}</span>}</span>
        {configuration.id===row.id && <span className="quiz-program-selected"><Check size={23}/><span className="sr-only">{t("Émission sélectionnée")}</span></span>}
      </button>)}</div>
      {presets.length>1 && <div className="quiz-program-navigation"><button type="button" className="secondary" aria-label={t("Émission précédente")} disabled={selectedIndex<=0} onClick={()=>select(selectedIndex-1)}><ChevronLeft size={22}/></button><span aria-live="polite">{selectedIndex+1} / {presets.length}</span><button type="button" className="secondary" aria-label={t("Émission suivante")} disabled={selectedIndex>=presets.length-1} onClick={()=>select(selectedIndex+1)}><ChevronRight size={22}/></button></div>}
    </div>}
    {!presets.length && <p>{t("Composez votre propre émission en créant un salon.")}</p>}
    <div className="quiz-studio-board"><div key={configuration.id} className="quiz-program-values" aria-live="polite"><h2>{perRound} {t(perRound === "1" ? "question par manche" : "questions par manche")}</h2><p>≈ {quizDurationLabel(quizDurationEstimate(configuration, presentation))} · {t("2 à 16 joueurs")}</p>{configuration.playable===false && <p role="status">{t("Indisponible — questions insuffisantes")} ({configuration.availableQuestions} / {rules.totalQuestions}).</p>}<details><summary>{t("Détail des manches")}</summary><p>{configuration.description}</p><QuizRoundTrack total={rules.totalQuestions} rounds={rules.rounds} finale={options.finale}/></details></div><button type="button" className="quiz-studio-start" disabled={disabled || loading || configuration.playable===false} onClick={onCreate}><Play size={26}/>{t(loading ? "Préparation…" : "Créer un salon")}</button></div>
  </section>;
}
