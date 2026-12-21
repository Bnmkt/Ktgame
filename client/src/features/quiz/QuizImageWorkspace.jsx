import { createPortal } from "react-dom";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { Dialog } from "../../components/common/Dialog.jsx";
import { useLocale } from "../../locales/LocaleProvider.jsx";
import { useQuizImageClock } from "./QuizImageZoom.jsx";
import "./quiz-image-zoom.css";

const ImageControlsContext=createContext(null);

export function QuizImageWorkspace({children,overlay,navigation}) {
  const {t}=useLocale(),clock=useQuizImageClock();
  const [expanded,setExpanded]=useState(false),[controls,setControls]=useState(null);
  useEffect(()=>setExpanded(false),[clock?.questionId]);
  const body=<ImageControlsContext.Provider value={controls}><div className="quiz-image-workspace" data-quiz-expanded={expanded} onContextMenuCapture={event=>{event.preventDefault();event.stopPropagation();}}>
    <div className="quiz-image-control-panel">{navigation}<div ref={setControls}/></div>
    <div className="quiz-image-workspace-body">{children}{overlay&&<div className="quiz-image-response">{overlay}</div>}</div>
  </div></ImageControlsContext.Provider>;
  return <div className="quiz-image-workspace-shell"><button type="button" className="quiz-image-open" onClick={()=>setExpanded(true)}>{t("Agrandir l’image")}</button>{expanded?<Dialog title={t("Image agrandie")} className="quiz-image-dialog quiz-image-workspace-dialog" layerClassName="quiz-image-layer" onClose={()=>setExpanded(false)}>{clock?.deadline!=null&&<span className="quiz-image-time" role="timer">{t("Temps restant")} : {Math.max(0,Math.ceil((clock.deadline-clock.now)/1000))} s</span>}{body}</Dialog>:body}</div>;
}

export function QuizImageViewport({children,onPoint,disabled=false,aspect=1}) {
  const controls=useContext(ImageControlsContext);
  const {t}=useLocale(),viewport=useRef(null),plane=useRef(null),pointers=useRef(new Map()),gesture=useRef(null),live=useRef({scale:1,x:0,y:0,maxX:0,maxY:0});
  const [view,setView]=useState(live.current);
  function apply(next){
    const box=viewport.current?.getBoundingClientRect(),scale=Math.max(1,Math.min(12,next.scale));
    const maxX=Math.max(0,((plane.current?.offsetWidth??0)*scale-(box?.width??0))/2),maxY=Math.max(0,((plane.current?.offsetHeight??0)*scale-(box?.height??0))/2);
    live.current={scale,maxX,maxY,x:Math.max(-maxX,Math.min(maxX,next.x)),y:Math.max(-maxY,Math.min(maxY,next.y))};setView(live.current);
  }
  function zoom(scale,anchor={x:0,y:0}){const old=live.current,next=Math.max(1,Math.min(12,scale)),ratio=next/old.scale;apply({scale:next,x:anchor.x-(anchor.x-old.x)*ratio,y:anchor.y-(anchor.y-old.y)*ratio});}
  const wheel=useRef(null);
  wheel.current=event=>{event.preventDefault();const box=viewport.current.getBoundingClientRect();zoom(live.current.scale*Math.exp(-event.deltaY*.002),{x:event.clientX-box.left-box.width/2,y:event.clientY-box.top-box.height/2});};
  useEffect(()=>{const el=viewport.current,handler=e=>wheel.current(e);el.addEventListener("wheel",handler,{passive:false});return()=>el.removeEventListener("wheel",handler);},[]);
  const resize=useRef(null);resize.current=()=>apply(live.current);
  useEffect(()=>{const observer=new ResizeObserver(()=>resize.current());observer.observe(viewport.current);observer.observe(plane.current);return()=>observer.disconnect();},[]);
  function down(event){
    if(![0,2].includes(event.button)||event.target.closest("button,input,textarea,select"))return;
    event.preventDefault();event.currentTarget.setPointerCapture(event.pointerId);
    if(!pointers.current.size)gesture.current={x:event.clientX,y:event.clientY,moved:false,pinch:false,pan:event.button===2||event.pointerType==="touch",button:event.button};
    pointers.current.set(event.pointerId,{x:event.clientX,y:event.clientY});
    if(pointers.current.size>1)gesture.current.pinch=true;
    event.currentTarget.querySelector('svg[tabindex="0"]')?.focus({preventScroll:true});
  }
  function move(event){
    const old=pointers.current.get(event.pointerId);if(!old)return;
    const before=[...pointers.current.values()],next={x:event.clientX,y:event.clientY};pointers.current.set(event.pointerId,next);
    const g=gesture.current;if(Math.hypot(next.x-g.x,next.y-g.y)>5)g.moved=true;
    if(pointers.current.size>1){
      const after=[...pointers.current.values()],distance=rows=>Math.hypot(rows[1].x-rows[0].x,rows[1].y-rows[0].y),box=viewport.current.getBoundingClientRect();
      zoom(live.current.scale*distance(after)/Math.max(1,distance(before)),{x:(after[0].x+after[1].x)/2-box.left-box.width/2,y:(after[0].y+after[1].y)/2-box.top-box.height/2});
    }else if(g.pan&&g.moved)apply({...live.current,x:live.current.x+next.x-old.x,y:live.current.y+next.y-old.y});
  }
  function release(event){
    if(!pointers.current.has(event.pointerId))return;
    const g=gesture.current;
    pointers.current.delete(event.pointerId);
    if(!pointers.current.size){if(g&&!g.moved&&!g.pinch&&g.button===0)place(event.clientX,event.clientY);gesture.current=null;}
  }
  function place(clientX,clientY){
    if(!onPoint||disabled)return;
    const box=plane.current.getBoundingClientRect(),x=(clientX-box.left)/box.width,y=(clientY-box.top)/box.height;
    if(x>=0&&x<=1&&y>=0&&y<=1)onPoint({x,y});
  }
  function cancel(event){pointers.current.delete(event.pointerId);if(!pointers.current.size)gesture.current=null;}
  const toolbar=<div className="quiz-image-tools"><button type="button" aria-label={t("Réduire le zoom")} onClick={()=>zoom(view.scale/1.4)}>−</button><output aria-label={t("Niveau de zoom")}>{Math.round(view.scale*100)} %</output><button type="button" aria-label={t("Augmenter le zoom")} onClick={()=>zoom(view.scale*1.4)}>+</button><button type="button" onClick={()=>apply({scale:1,x:0,y:0})}>{t("Réinitialiser")}</button>{onPoint&&<button type="button" disabled={disabled} onClick={()=>{const box=viewport.current.getBoundingClientRect();place(box.left+box.width/2,box.top+box.height/2);}}>{t("Placer au centre")}</button>}</div>;
  return <div className="quiz-image-interactive" style={{"--quiz-location-aspect":aspect}}>
    {controls?createPortal(toolbar,controls):toolbar}
    <div className="quiz-image-pan-viewport" ref={viewport} role="group" tabIndex={0} aria-label={t("Image : zoom et déplacement")} onPointerDown={down} onPointerMove={move} onPointerUp={release} onPointerCancel={cancel} onLostPointerCapture={cancel} onContextMenuCapture={event=>{event.preventDefault();event.stopPropagation();}} onKeyDown={event=>{if(["+","=","-"].includes(event.key)){event.preventDefault();zoom(view.scale*(event.key==="-"?1/1.4:1.4));}}}>
      <div className="quiz-image-edges" aria-label={t("Déplacements possibles")}>{[["left",view.x<view.maxX-.5,"Voir plus à gauche","M15 5l-7 7 7 7"],["right",view.x>-view.maxX+.5,"Voir plus à droite","M9 5l7 7-7 7"],["top",view.y<view.maxY-.5,"Voir plus en haut","M5 15l7-7 7 7"],["bottom",view.y>-view.maxY+.5,"Voir plus en bas","M5 9l7 7 7-7"]].map(([side,available,label,path])=><span key={side} className={`quiz-image-edge quiz-image-edge-${side}`} data-quiz-available={available} role="img" aria-label={`${t(label)} : ${t(available?"possible":"limite atteinte")}`}><svg viewBox="0 0 24 24" aria-hidden="true"><path d={path}/></svg></span>)}</div>
      <div className="quiz-image-plane" ref={plane} style={{transform:`translate(${view.x}px,${view.y}px) scale(${view.scale})`,"--quiz-image-scale":view.scale}}>{children}</div>
    </div>
    <div className="quiz-image-guide">
      {onPoint&&<span><QuizMouseIcon side="left"/>{t("Clic gauche : placer le repère")}</span>}
      <span><QuizMouseIcon side="right"/>{t("Clic droit maintenu : déplacer")}</span>
      <span>{t("Molette : zoom · Tactile : glisser et pincer")}</span>
      <small>{t("Bord vert : déplacement possible · Bord rouge : limite atteinte")}{onPoint&&` · ${t("Clavier : flèches pour le repère")}`}</small>
    </div>
  </div>;
}

function QuizMouseIcon({side}) {
 return <svg className="quiz-image-mouse" viewBox="0 0 24 32" aria-hidden="true"><rect x="3" y="1" width="18" height="30" rx="9" fill="none" stroke="currentColor" strokeWidth="2"/><path d={side==="left"?"M11 3a7 7 0 0 0-6 7v4h6Z":"M13 3a7 7 0 0 1 6 7v4h-6Z"} fill="currentColor"/><path d="M12 2v13M3 15h18" fill="none" stroke="currentColor" strokeWidth="1.5"/></svg>;
}
