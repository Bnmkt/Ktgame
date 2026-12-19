import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useLocale } from "../../locales/LocaleProvider.jsx";
import { quizDurationEstimate, quizDurationLabel } from "./quiz-room-timing.js";
import { Check, Play, ChevronLeft, ChevronRight } from "lucide-react";
import QuizRoundTrack from "./QuizRoundTrack.jsx";
import QuizPoster from "./QuizPoster.jsx";
import { quizRoundQuestions } from "./room-setup.js";
import "./quiz-studio.css";
export default function QuizStudio({ configuration, presets, onSelect, onCreate, disabled, loading, presentation }) {
  const { t } = useLocale();
  const track = useRef(null), scrollTimer = useRef(null), immediate = useRef(true), manualScroll = useRef(false);
  const { rules, options } = configuration;
  const size=presets.length, selectedIndex=Math.max(0,presets.findIndex(row=>row.id===configuration.id));
  const [position,setPosition]=useState(()=>size>1?size+selectedIndex:selectedIndex);
  const positionRef=useRef(position);positionRef.current=position;
  const copies=size>1?3:1;
  const cards=Array.from({length:copies},(_,copy)=>presets.map((row,index)=>({row,index,slot:copy*size+index}))).flat();
  const counts = quizRoundQuestions(rules.totalQuestions, rules.rounds);
  const perRound = counts.length ? Math.min(...counts) === Math.max(...counts) ? String(counts[0]) : `${Math.min(...counts)} à ${Math.max(...counts)}` : "—";
  const selectedRef=useRef(selectedIndex);selectedRef.current=selectedIndex;
  const onSelectRef=useRef(onSelect);onSelectRef.current=onSelect;
  useEffect(()=>{
    if(size && (positionRef.current%size!==selectedIndex || positionRef.current>=size*copies)){
      immediate.current=true;setPosition((size>1?size:0)+selectedIndex);
    }
  },[selectedIndex,size,copies]);
  useLayoutEffect(()=>{
    const viewport=track.current,card=viewport?.children[position];
    if(!card)return;
    viewport.scrollTo({left:card.offsetLeft-(viewport.clientWidth-card.offsetWidth)/2,behavior:immediate.current||window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
    immediate.current=false;
  },[position,size]);
  useEffect(()=>{
    const viewport=track.current;if(!viewport)return;
    const observer=new ResizeObserver(()=>{const card=viewport.children[positionRef.current];if(card)viewport.scrollTo({left:card.offsetLeft-(viewport.clientWidth-card.offsetWidth)/2,behavior:'instant'});});
    observer.observe(viewport);
    return()=>{observer.disconnect();clearTimeout(scrollTimer.current);};
  },[size]);
  function select(slot,focus=false){
    if(!size)return;
    const index=((slot%size)+size)%size;
    if(slot<0||slot>=cards.length){slot=(size>1?size:0)+index;immediate.current=true;}
    clearTimeout(scrollTimer.current);manualScroll.current=false;
    setPosition(slot);onSelect(presets[index].id);
    if(focus)track.current?.children[slot]?.focus({preventScroll:true});
  }
  function settle(){
    clearTimeout(scrollTimer.current);
    scrollTimer.current=setTimeout(()=>{
      const viewport=track.current;if(!viewport||!size)return;
      const center=viewport.scrollLeft+viewport.clientWidth/2,rows=[...viewport.children];
      const nearest=rows.reduce((best,card,index)=>Math.abs(card.offsetLeft+card.offsetWidth/2-center)<Math.abs(rows[best].offsetLeft+rows[best].offsetWidth/2-center)?index:best,0);
      const index=(manualScroll.current?nearest:positionRef.current)%size,normalized=size>1?size+index:index;
      manualScroll.current=false;
      const hadFocus=viewport.contains(document.activeElement);
      immediate.current=true;setPosition(normalized);
      if(normalized===positionRef.current){const card=rows[normalized],left=card.offsetLeft-(viewport.clientWidth-card.offsetWidth)/2;if(Math.abs(viewport.scrollLeft-left)>1)viewport.scrollTo({left,behavior:"instant"});}
      if(index!==selectedRef.current)onSelectRef.current(presets[index].id);
      if(hadFocus)viewport.children[normalized]?.focus({preventScroll:true});
    },180);
  }
  return <section className="quiz-studio" aria-labelledby="quiz-studio-title">
    <div className="quiz-studio-lights" aria-hidden="true">{Array.from({length:6},(_,i)=><i key={i} style={{"--quiz-projector":i}}/>)}</div>
    <h1 id="quiz-studio-title">{t("Choisissez votre émission")}</h1>
    {!!presets.length && <div className="quiz-program-carousel" role="region" aria-roledescription={t("Carrousel")} aria-label={t("Émissions")}>
      <div className="quiz-program-window">
      <div className="quiz-studio-presets" ref={track} onPointerDown={()=>{manualScroll.current=true;}} onWheel={()=>{manualScroll.current=true;}} onScroll={settle} onKeyDown={event=>{
        const index=event.key==='ArrowLeft'?position-1:event.key==='ArrowRight'?position+1:event.key==='Home'?(size>1?size:0):event.key==='End'?(size>1?size:0)+size-1:null;
        if(index!==null){event.preventDefault();select(index,true);}
      }}>{cards.map(({row,index,slot}) => <button type="button" className="quiz-program-card" key={`${slot}-${row.id}`} data-quiz-program={row.id} aria-pressed={position===slot} tabIndex={position===slot?0:-1} data-quiz-available={row.playable!==false} onClick={() => select(slot)}>
        <QuizPoster ambience={row} index={index}/><span className="quiz-program-copy"><strong>{row.name}</strong><small>{row.rules.rounds} {t("manches")} · {row.rules.totalQuestions} {t("questions")} · ≈ {quizDurationLabel(quizDurationEstimate(row, presentation))}</small>{row.playable===false && <span className="quiz-program-unavailable">{t("Indisponible")} · {row.availableQuestions} / {row.rules.totalQuestions} {t("questions disponibles")}</span>}</span>
        {position===slot && <span className="quiz-program-selected"><Check size={23}/><span className="sr-only">{t("Émission sélectionnée")}</span></span>}
      </button>)}</div>
      {size>1 && <><button type="button" className="quiz-program-arrow quiz-program-arrow-previous" aria-label={t("Émission précédente")} onClick={()=>select(position-1)}><ChevronLeft size={26} aria-hidden="true"/></button><button type="button" className="quiz-program-arrow quiz-program-arrow-next" aria-label={t("Émission suivante")} onClick={()=>select(position+1)}><ChevronRight size={26} aria-hidden="true"/></button></>}
      </div>
      <div className="quiz-program-dots" role="group" aria-label={t("Émissions")}>{presets.map((row,index)=><button type="button" key={row.id} className="quiz-program-dot" aria-label={`${t("Choisir l’émission")} : ${row.name}${row.playable===false?` · ${t("Indisponible")}`:""}`} title={row.name} aria-pressed={selectedIndex===index} data-quiz-available={row.playable!==false} onClick={()=>{const delta=index-selectedIndex,step=size>1&&Math.abs(delta)>size/2?delta-Math.sign(delta)*size:delta;select(position+step);}}><span aria-hidden="true"/></button>)}</div>
    </div>}
    {!presets.length && <p>{t("Composez votre propre émission en créant un salon.")}</p>}
    <div className="quiz-studio-board"><div key={configuration.id} className="quiz-program-values" aria-live="polite"><h2>{perRound} {t(perRound === "1" ? "question par manche" : "questions par manche")}</h2><p>≈ {quizDurationLabel(quizDurationEstimate(configuration, presentation))} · {t("2 à 16 joueurs")}</p>{configuration.playable===false && <p role="status">{t("Indisponible — questions insuffisantes")} ({configuration.availableQuestions} / {rules.totalQuestions}).</p>}<details><summary>{t("Détail des manches")}</summary><p>{configuration.description}</p><QuizRoundTrack total={rules.totalQuestions} rounds={rules.rounds} finale={options.finale}/></details></div><button type="button" className="quiz-studio-start" disabled={disabled || loading || configuration.playable===false} onClick={onCreate}><Play size={26}/>{t(loading ? "Préparation…" : "Créer un salon")}</button></div>
  </section>;
}
