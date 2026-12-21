import { useLocale } from "../../locales/LocaleProvider.jsx";
import { QuizImageWorkspace, QuizImageViewport } from "./QuizImageWorkspace.jsx";
import { useState } from "react";
import { API_URL } from "../../api.js";
import { quizLocationMedia, hasQuizRecognition, quizUnitPoint, quizLocationScale, quizLocationAccuracy, quizLocationIssue, quizLocationFalloffShape, quizRecognitionMedia, quizMarkerColour } from "./quiz-location.js";
import "./quiz-location.css";

function Zone({ region, aspect }) {
  if (!region) return null;
  const scale=quizLocationScale(aspect);
  if(region.type==="rectangle") return <rect className="quiz-location-zone" x={region.x} y={region.y} width={region.width} height={region.height}/>;
  if(region.type==="circle") return <ellipse className="quiz-location-zone" cx={region.x} cy={region.y} rx={region.radius/scale.x} ry={region.radius/scale.y}/>;
  return <polygon className="quiz-location-zone" points={region.points.map(p=>`${p.x},${p.y}`).join(" ")}/>;
}
export function QuizLocationCanvas(props) {
  return <QuizLocationImage key={props.mediaId} {...props}/>;
}
function QuizLocationImage({ mediaId, point, region, falloff, markers=[], selectedPlayer, onSelectPlayer, onPoint, onDimensions, disabled=false, label="Placer le repère", children }) {
  const [aspect,setAspect]=useState(1),[loaded,setLoaded]=useState(false),[failed,setFailed]=useState(false);
  const scale=quizLocationScale(aspect),enabled=Boolean(onPoint)&&loaded&&!disabled;
  const halo=falloff?quizLocationFalloffShape({region,falloff,aspect}):null;
  const Halo=halo?.tag;
  return <QuizImageViewport aspect={aspect} onPoint={enabled?onPoint:undefined} disabled={disabled}><div className="quiz-location-canvas" style={{"--quiz-location-aspect":aspect}}>
    {failed ? <p role="alert">Image indisponible. <button type="button" onClick={()=>{setFailed(false);setLoaded(false);}}>Réessayer</button></p> : <>
      <img src={`${API_URL}/api/media/${encodeURIComponent(mediaId)}`} alt="Support de localisation" draggable={false} onLoad={event=>{const ratio=event.currentTarget.naturalWidth/event.currentTarget.naturalHeight;setAspect(ratio);setLoaded(true);onDimensions?.(ratio);}} onError={()=>setFailed(true)}/>
      {loaded && <svg viewBox="0 0 1 1" preserveAspectRatio="none" role={onPoint?"button":"img"} aria-label={label} aria-disabled={onPoint?!enabled:undefined} tabIndex={enabled?0:undefined}
        onKeyDown={event=>{if(!enabled)return;const delta=event.shiftKey?.05:.01,p=point??{x:.5,y:.5};if(["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Enter"," "].includes(event.key)){event.preventDefault();onPoint({x:Math.max(0,Math.min(1,p.x+(event.key==="ArrowLeft"?-delta:event.key==="ArrowRight"?delta:0))),y:Math.max(0,Math.min(1,p.y+(event.key==="ArrowUp"?-delta:event.key==="ArrowDown"?delta:0)))});}}}>
        {halo&&<g className="quiz-location-falloff"><Halo {...halo.attributes}/></g>}
        <Zone region={region} aspect={aspect}/>
        {point && <g className="quiz-location-pin"><ellipse cx={point.x} cy={point.y} rx={.012/scale.x} ry={.012/scale.y}/><path d={`M ${point.x-.025/scale.x} ${point.y} H ${point.x+.025/scale.x} M ${point.x} ${point.y-.025/scale.y} V ${point.y+.025/scale.y}`}/></g>}
      </svg>}
      {loaded && markers.map(marker => {
        const angle=marker.point.y<.15?180:marker.point.x<.07?90:marker.point.x>.93?-90:0;
        return <button key={marker.id} type="button" className="quiz-location-player-pin" data-quiz-location-player={marker.id} style={{left:`${marker.point.x*100}%`,top:`${marker.point.y*100}%`,"--quiz-pin-colour":quizMarkerColour(marker.number),"--quiz-pin-angle":`${angle}deg`}} aria-label={`${marker.name} · ${marker.delta} pts`} title={`${marker.name} · ${marker.delta} pts`} aria-pressed={selectedPlayer===marker.id} onClick={()=>onSelectPlayer?.(marker.id)}>
          <svg viewBox="0 0 40 52" aria-hidden="true"><path className="quiz-location-marker-shape" d="M20 52C17 43 2 32 2 20a18 18 0 1 1 36 0c0 12-15 23-18 32Z"/><circle className="quiz-location-marker-disc" cx="20" cy="20" r="12"/><text x="20" y="20" dy=".35em" textAnchor="middle" transform={`rotate(${-angle} 20 20)`}>{marker.number}</text><circle className="quiz-location-marker-tip" cx="20" cy="52" r="1.5"/></svg>
        </button>;
      })}
    </>}{children}
  </div></QuizImageViewport>;
}

export function QuizLocationAnswer({ question, value, onChange, disabled }) {
  const recognition=hasQuizRecognition(question);
  const [map,setMap]=useState(question.format!=="locate"||quizUnitPoint(value));
  const point=quizUnitPoint(value)?value:null;
  return <section className="quiz-location-answer" aria-label="Localisation" data-quiz-identifying={recognition&&!map}>
    {question.format==="locate" && <div className="quiz-location-tabs"><button type="button" className={!map?"":"secondary"} aria-pressed={!map} onClick={()=>setMap(false)}>{recognition?"1 · Nom du jeu":"Voir l’image"}</button><button type="button" className={map?"":"secondary"} aria-pressed={map} disabled={recognition&&!value?.text?.trim()&&!disabled} onClick={()=>setMap(true)}>{recognition?"2 · Emplacement":"Placer sur la carte"}</button></div>}
    {map ? <QuizImageWorkspace><QuizLocationCanvas key={quizLocationMedia(question)} mediaId={quizLocationMedia(question)} point={point} onPoint={next=>onChange?.(recognition?{text:value?.text??"",...next}:next)} disabled={disabled}/></QuizImageWorkspace> : <QuizRecognitionImages question={question} overlay={recognition&&<label className="quiz-location-name">Nom du jeu<input aria-label="Nom du jeu" maxLength={1500} disabled={disabled} value={value?.text??""} onChange={event=>onChange?.({...point,text:event.target.value})} autoComplete="off" placeholder="Quel est ce jeu ?"/></label>}/>}

  </section>;
}

export function QuizLocationRegionEditor({ question, onChange }) {
  const {t}=useLocale();
  const solution=question.solution,aspect=solution.aspect??1;
  const [type,setType]=useState(solution.region?.type??"rectangle"),[points,setPoints]=useState(solution.region?.type==="polygon"?solution.region.points:[]);
  const scale=quizLocationScale(aspect);
  function draw(point) {
    const next=[...points,point];
    if(type==="polygon") {if(next.length>64)return;setPoints(next);onChange({...solution,region:{type,points:next}});return;}
    if(points.length===0){setPoints([point]);onChange({...solution,region:null});return;}
    const a=points[0];setPoints([]);
    const region=type==="rectangle"?{type,x:Math.min(a.x,point.x),y:Math.min(a.y,point.y),width:Math.abs(a.x-point.x),height:Math.abs(a.y-point.y)}:{type,x:a.x,y:a.y,radius:Math.min(Math.hypot((a.x-point.x)*scale.x,(a.y-point.y)*scale.y),a.x*scale.x,(1-a.x)*scale.x,a.y*scale.y,(1-a.y)*scale.y)};
    onChange({...solution,region});
  }
  return <fieldset className="quiz-location-region"><legend>Zone attendue</legend>
    <label>Forme de la zone<select value={type} onChange={event=>{setType(event.target.value);setPoints([]);onChange({...solution,region:null});}}><option value="rectangle">Carré / rectangle</option><option value="circle">Cercle</option><option value="polygon">Polygone</option></select></label>
    <p>{type==="rectangle"?"Clique sur deux coins opposés du rectangle.":type==="circle"?"Clique sur le centre, puis le bord du cercle.":"Clique sur les sommets dans l’ordre (3 à 64). Le contour se ferme automatiquement."}</p>
    {quizLocationMedia(question) && <QuizLocationCanvas mediaId={quizLocationMedia(question)} label="Dessiner la zone" point={points.at(-1)} region={solution.region} falloff={solution.falloff} onPoint={draw} onDimensions={ratio=>{if(ratio!==aspect)onChange({...solution,aspect:ratio});}}/>}
    <p className="quiz-location-region-key">{t("Zone verte : précision maximale. Zone dorée : points partiels jusqu’au bord extérieur. Au-delà : zéro point de localisation.")}</p>
    <div className="actions"><button type="button" className="secondary" onClick={()=>{setPoints([]);onChange({...solution,region:null});}}>Recommencer la zone</button>{type==="polygon"&&points.length>0&&<button type="button" className="secondary" onClick={()=>{const next=points.slice(0,-1);setPoints(next);onChange({...solution,region:next.length?{type,points:next}:null});}}>Retirer le dernier point</button>}</div>
    <label>Distance pour atteindre zéro point (% du grand côté)<input type="number" min="0.1" max="200" step="0.1" value={Math.round((solution.falloff??.25)*1000)/10} onChange={event=>onChange({...solution,falloff:Number(event.target.value)/100})}/></label>
    <small>Précision maximale dans la zone ; décroissance linéaire jusqu’à zéro à cette distance du bord. Le bonus de rapidité et les pouvoirs de la partie restent applicables.</small>
    {solution.region && quizLocationIssue({...solution,aspect}) && <p role="status">{quizLocationIssue({...solution,aspect})}</p>}
  </fieldset>;
}

export function QuizLocationCorrection({ question, answer, markers=[], selectedPlayer, onSelectPlayer, compact=false }) {
  if(!question.solution?.region)return null;
  return <section className="quiz-location-correction" aria-label="Correction de localisation"><QuizImageWorkspace><QuizLocationCanvas mediaId={quizLocationMedia(question)} region={question.solution.region} point={markers.length?null:quizUnitPoint(answer)?answer:null} markers={markers} selectedPlayer={selectedPlayer} onSelectPlayer={onSelectPlayer} label="Zone attendue et repère"/></QuizImageWorkspace>{!compact && hasQuizRecognition(question) && <p>Nom proposé : {answer?.text || "Sans réponse"} · Nom attendu : {question.solution.reference}</p>}{!compact && <p>Zone verte : réponse attendue.{quizUnitPoint(answer)?` Repère : ${Math.round(quizLocationAccuracy(question.solution,answer)*100)} % de précision.`:" Aucun repère enregistré."}</p>}</section>;
}

export function QuizLocationResults({ session }) {
  const { t } = useLocale();
  const [selected,setSelected]=useState(session.me?.result?.playerId??session.results?.[0]?.playerId??"");
  if(session.phase!=="correction")return null;
  const result=session.results?.find(row=>row.playerId===selected);
  const markers=(session.results??[]).map((row,index)=>({id:row.playerId,number:index+1,name:session.players.find(player=>player.id===row.playerId)?.pseudo??t("Joueur supprimé"),delta:row.delta,point:row.answer})).filter(row=>quizUnitPoint(row.point));
  return <section className="quiz-location-results"><label>{t("Repère du joueur")}<select aria-label={t("Repère du joueur")} value={selected} onChange={event=>setSelected(event.target.value)}>{session.results?.map(row=><option key={row.playerId} value={row.playerId}>{session.players.find(player=>player.id===row.playerId)?.pseudo} · {row.delta} pts</option>)}</select></label><QuizLocationCorrection question={session.question} answer={result?.answer} markers={markers} selectedPlayer={selected} onSelectPlayer={setSelected}/>
    {result&&<div className="quiz-location-score" role="status"><strong>{t("Réussite du placement")} : {Math.round((quizUnitPoint(result.answer)?quizLocationAccuracy(session.question.solution,result.answer):0)*100)} %</strong><span>{t("Points de précision")} : {result.exactnessPoints ?? 0} · {t("Rapidité")} : {result.speedPoints ?? 0} · {t("Multiplicateur")} : ×{result.multiplier ?? 1}</span><b>{t("Total gagné")} : {result.delta} pts</b></div>}
    <ul className="quiz-location-player-key" aria-label={t("Repères des joueurs")}>{markers.map(marker=><li key={marker.id}><button type="button" aria-pressed={selected===marker.id} onClick={()=>setSelected(marker.id)}>{marker.number} · {marker.name} · {marker.delta} pts</button></li>)}</ul>
  </section>;
}

export function QuizRecognitionImages({question,overlay}) {
  const {t}=useLocale(),images=quizRecognitionMedia(question),[index,setIndex]=useState(0);
  const selected=Math.min(index,Math.max(0,images.length-1));
  return <QuizImageWorkspace overlay={overlay} navigation={images.length>1&&<div className="quiz-recognition-navigation" aria-label={t("Images à reconnaître")}>{images.map((id,i)=><button type="button" key={id} aria-pressed={i===selected} onClick={()=>setIndex(i)}>{t("Image")} {i+1}</button>)}</div>}><div className="quiz-recognition-gallery">
    {images[selected]&&<QuizLocationCanvas mediaId={images[selected]} label={t("Image à reconnaître")}/>}
  </div></QuizImageWorkspace>;
}
