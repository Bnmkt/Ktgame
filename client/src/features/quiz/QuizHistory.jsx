import { QuizMatchDistinctions } from "./QuizDistinctions.jsx";
import { useEffect, useState } from 'react';
import { api, API_URL } from '../../api.js';
import { Dialog } from '../../components/common/Dialog.jsx';
import { useLocale } from '../../locales/LocaleProvider.jsx';
import { QuizLiveStatistics, QuizCorrectionStatistics, quizScoreOriginLabels } from './QuizLiveStatistics.jsx';
import { quizOutcome, quizPlayerStatistics } from './quiz-statistics.js';
import { QuizQuestionPrompt } from './QuizQuestionSurface.jsx';
import { QuizQuestionReference } from './QuizQuestionReference.jsx';
import { QuizLocationCorrection } from './QuizLocation.jsx';
import { isQuizLocation } from './quiz-location.js';
import { QuizImageZoomProvider, QuizZoomButton } from './QuizImageZoom.jsx';
import { quizFormats } from './catalog.js';
import './quiz-history.css';

const outcomeNames = { win:'Victoire', loss:'Défaite', abandoned:'Abandon', cancelled:'Partie annulée', finished:'Partie terminée' };
const resultNames = {correct:'Réponses correctes',incorrect:'Réponses incorrectes',partial:'Réponses partielles',absent:'Sans réponse'};
function answerText(question, answer, t) {
  if (!answer) return t('Sans réponse');
  if (answer.reference) return answer.reference;
  if (answer.text !== undefined) return answer.text || t('Sans réponse');
  if (typeof answer.value === 'boolean') return t(answer.value ? 'Vrai' : 'Faux');
  if (answer.region || answer.x !== undefined) return t('Repère sur l’image');
  return answer.optionIds?.map(id=>question.options?.find(row=>row.id===id)?.text ?? t('Donnée indisponible')).join(question.format==='order'?' → ':' · ') || t('Donnée indisponible');
}
const duration = value => value == null ? null : `${Math.floor(value/60000)} min ${Math.floor(value/1000)%60} s`;

export function QuizHistoricalReport({ matchId, userId, onClose, initialReport, title = 'Bilan de la partie' }) {
  const { t } = useLocale(), [report,setReport]=useState(initialReport ?? null), [error,setError]=useState(''), [playerId,setPlayerId]=useState(null), [filter,setFilter]=useState(''), [tab,setTab]=useState('Résumé');
  useEffect(()=>{
    if(initialReport)return;
    let active=true;setReport(null);setError('');
    api(`/api/quiz/history/${matchId}`).then(value=>{if(active)setReport(value);}).catch(failure=>{if(active)setError(failure.message);});
    return ()=>{active=false;};
  },[matchId,initialReport]);
  const room=report ? {...report,adjustments:report.adjustments??[],powers:report.rules?.powers??{},history:report.history??[],options:report.options??{}} : null;
  const missing=t('Donnée indisponible'), own=room && quizPlayerStatistics(room.history,userId);
  return <><Dialog title={t(title)} onClose={onClose} className="quiz-statistics-dialog" layerClassName="quiz-statistics-layer">
    {error && <p role="alert">{error}</p>}{!report&&!error&&<p role="status">{t('Chargement…')}</p>}
    {room && <QuizImageZoomProvider room={{matchId:report.id}}><div className="quiz-history-report">
      <p>{report.startedAt == null ? missing : new Date(report.startedAt).toLocaleString()} · {duration(report.activeDurationMs) ?? missing} · {report.ambience?.name ?? t('Personnalisée')}</p>
      <div className="quiz-statistics-tabs" role="tablist" aria-label={t('Bilan de la partie')}>{['Résumé','Manches','Questions'].map(name=><button type="button" role="tab" key={name} aria-selected={tab===name} onClick={()=>setTab(name)}>{t(name)}</button>)}</div>
      <div role="tabpanel" aria-label={t(tab)}>
        {tab==='Résumé' && <><ol className="quiz-history-ranking">{report.ranking.map(player=><li key={player.id}><button type="button" onClick={()=>setPlayerId(player.id)}>#{player.rank} · {player.pseudo} · {player.score} pts</button></li>)}</ol>
          {report.players.filter(row=>!report.ranking.some(rank=>rank.id===row.id)).map(player=><button type="button" key={player.id} onClick={()=>setPlayerId(player.id)}>{player.pseudo} · {t(player.abandoned?'Abandon':'Statistiques de la partie')}</button>)}
          <dl className="quiz-statistics-metrics">{[['Réponses correctes',own.incomplete?null:own.correct],['Taux de réussite',own.incomplete||own.successRate==null?null:`${Math.round(own.successRate*100)} %`],['Meilleure série',own.incomplete?null:own.bestStreak],['XP obtenue',report.awards?.[userId]?.xp],['Jetons obtenus',report.awards?.[userId]?.tokens]].map(([label,value])=><div key={label}><dt>{t(label)}</dt><dd>{value??missing}</dd></div>)}</dl>
          <QuizMatchDistinctions room={room}/>{report.dataVersion===0&&<p>{t('Certaines données anciennes sont indisponibles.')}</p>}
          <p>{t('Ouvrez un joueur pour consulter son score, ses pouvoirs et comparer les participants.')}</p>
        </>}
        {tab==='Manches' && (report.summaries.length ? report.summaries.map(round=><details key={round.round}><summary>{t('Manche')} {round.round}</summary><ol>{round.players?.map(player=><li key={player.id}>{report.players.find(row=>row.id===player.id)?.pseudo??t('Joueur supprimé')} · {player.roundScore??player.score??missing} pts</li>)}</ol></details>):<p>{missing}</p>)}
        {tab==='Questions' && <><label>{t('Filtrer mes réponses')}<select aria-label={t("Filtrer mes réponses")} value={filter} onChange={event=>setFilter(event.target.value)}><option value="">{t('Toutes les questions')}</option>{Object.entries(resultNames).map(([id,name])=><option key={id} value={id}>{t(name)}</option>)}</select></label>
          {room.history.filter(record=>!filter||record.results.some(row=>row.playerId===userId&&row.participated===true&&quizOutcome(row)===filter)).map((record,index)=><HistoricalQuestion key={record.sessionId??index} record={record} players={report.players} userId={userId}/>)}
        </>}
      </div>
    </div></QuizImageZoomProvider>}
  </Dialog>{playerId&&room&&<QuizLiveStatistics room={room} playerId={playerId} onClose={()=>setPlayerId(null)}/>}</>;
}

function HistoricalQuestion({ record, players, userId }) {
  const {t}=useLocale(), [open,setOpen]=useState(false), [selected,setSelected]=useState(userId);
  const question=record.question, result=record.results.find(row=>row.playerId===selected);
  return <details className="quiz-history-question" onToggle={event=>setOpen(event.currentTarget.open)}><summary>{question.prompt} · {t('Manche')} {record.round??t('Donnée indisponible')}</summary>
    {open&&<><QuizQuestionPrompt question={question} level="h3"/><p><strong>{t('Réponse officielle')} :</strong> {answerText(question,question.solution,t)}</p><p>{question.explanation}</p><p>{question.source || t("Donnée indisponible")}</p><QuizQuestionReference id={question.id} revision={question.revision}/>
      {question.format==='locate' && question.mediaId && <QuizZoomButton mediaId={question.mediaId}><img src={`${API_URL}/api/media/${question.mediaId}`} alt={t('Image à reconnaître')}/></QuizZoomButton>}
      <QuizCorrectionStatistics session={{phase:'complete',question,results:record.results}}/>
      <label>{t('Joueur')}<select aria-label={t("Joueur")} value={selected} onChange={event=>setSelected(event.target.value)}>{record.results.map(row=><option key={row.playerId} value={row.playerId}>{players.find(player=>player.id===row.playerId)?.pseudo??t('Joueur supprimé')}</option>)}</select></label>
      <p>{t('Réponse donnée')} : {answerText(question,result?.answer,t)} · {result?.delta??t('Donnée indisponible')} pts</p>
      {result?.participated===undefined&&<p>{t('Certaines données anciennes sont indisponibles.')}</p>}
      {isQuizLocation(question)&&<QuizLocationCorrection question={question} answer={result?.answer}/>}
      {result?.ledger?.length>0&&<details><summary>{t('Décomposition du score')}</summary><ol>{result.ledger.map((entry,i)=><li key={entry.id??i}>{t(entry.explanation??quizScoreOriginLabels[entry.origin]??entry.origin)} · {entry.amount>0?'+':''}{entry.amount} · {entry.before} → {entry.after}</li>)}</ol></details>}
    </>}
  </details>;
}

export function QuizHistory({ userId }) {
  const {t}=useLocale(),[filters,setFilters]=useState({}),[query,setQuery]=useState({}),[page,setPage]=useState(1),[data,setData]=useState(null),[choices,setChoices]=useState(null),[error,setError]=useState(''),[selected,setSelected]=useState(null),[busy,setBusy]=useState(false),[retry,setRetry]=useState(0);
  useEffect(()=>{let active=true;api('/api/quiz/history/filters').then(value=>{if(active)setChoices(value);}).catch(failure=>{if(active)setError(failure.message);});return()=>{active=false;};},[userId,retry]);
  useEffect(()=>{let active=true;setBusy(true);setError('');const params=new URLSearchParams({...query,page:String(page),limit:'20'});api(`/api/quiz/history?${params}`).then(value=>{if(active)setData(value);}).catch(failure=>{if(active)setError(failure.message);}).finally(()=>{if(active)setBusy(false);});return()=>{active=false;};},[userId,query,page,retry]);
  const set=(key,value)=>setFilters(current=>({...current,[key]:value}));
  return <section className="quiz-history" aria-label={t('Historique KT Quiz')}><h2>{t('Historique KT Quiz')}</h2>
    <details><summary>{t('Filtrer les parties')}</summary><form onSubmit={event=>{event.preventDefault();setPage(1);setQuery(Object.fromEntries(Object.entries(filters).filter(([,value])=>value)));}}>
      <div className="quiz-statistics-filters">{[['from','Du'],['to','Au']].map(([key,label])=><label key={key}>{t(label)}<input aria-label={t(label)} type="date" value={filters[key]??''} onChange={event=>set(key,event.target.value)}/></label>)}
      {[
        ['outcome','Résultat',Object.entries(outcomeNames).filter(([id])=>['win','loss','abandoned'].includes(id)).map(([id,name])=>({id,name}))],
        ['visibility','Type de salon',[{id:'public',name:'Public'},{id:'private',name:'Privé'},{id:'friends',name:'Amis'}]],
        ['ambience','Ambiance',choices?.ambiences??[]],['category','Catégorie',choices?.categories??[]],['format','Format',quizFormats],
        ['difficulty','Difficulté',[{id:'easy',name:'Facile'},{id:'medium',name:'Moyen'},{id:'hard',name:'Difficile'}]],['participant','Participant',choices?.participants??[]]
      ].map(([key,label,options])=><label key={key}>{t(label)}<select aria-label={t(label)} value={filters[key]??''} onChange={event=>set(key,event.target.value)}><option value="">{t('Tous')}</option>{options.map(row=><option key={row.id} value={row.id}>{t(row.name??row.id)}</option>)}</select></label>)}</div>
      <button type="submit" disabled={busy}>{t('Appliquer les filtres')}</button><button type="button" className="secondary" onClick={()=>{setFilters({});setQuery({});setPage(1);}}>{t('Réinitialiser')}</button>
    </form></details>
    {error&&<p role="alert">{error} <button type="button" onClick={()=>setRetry(value=>value+1)}>{t('Réessayer')}</button></p>}{busy&&<p role="status">{t('Chargement…')}</p>}
    {data&&!busy&&<><p>{data.total} {t('parties enregistrées')}</p><ol className="quiz-history-list">{data.items.map(row=><li key={row.id}><button type="button" className="secondary" onClick={()=>setSelected(row.id)}><strong>{new Date(row.finishedAt).toLocaleString()} · {t(outcomeNames[row.outcome]??row.outcome)}</strong><span>{row.ambience?.name??t('Personnalisée')} · {row.participants} {t('joueurs')} · {row.rank==null?t('Donnée indisponible'):`#${row.rank}`} · {row.score} pts</span><span>{duration(row.activeDurationMs)??t('Donnée indisponible')} · {row.rounds??t('Donnée indisponible')} {t('manches')} · {row.correct??t('Donnée indisponible')} / {row.questions??t('Donnée indisponible')} · {row.successRate==null?t('Donnée indisponible'):`${Math.round(row.successRate*100)} %`}</span><span>{t('Meilleure série')} : {row.bestStreak??t('Donnée indisponible')} · {row.xp??t('Donnée indisponible')} XP · {row.tokens??t('Donnée indisponible')} {t('Jetons')}</span></button></li>)}</ol>
      <nav className="quiz-history-pagination" aria-label={t('Pages de l’historique')}><button type="button" disabled={page<=1} onClick={()=>setPage(value=>value-1)}>{t('Précédent')}</button><span>{page} / {Math.max(1,Math.ceil(data.total/data.limit))}</span><button type="button" disabled={page*data.limit>=data.total} onClick={()=>setPage(value=>value+1)}>{t('Suivant')}</button></nav></>}
    {selected&&<QuizHistoricalReport matchId={selected} userId={userId} onClose={()=>setSelected(null)}/>}
  </section>;
}
